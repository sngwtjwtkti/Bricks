/**
 * Set dressing: the finishing work a set designer does after the main build.
 *
 *  - Tops of walls, battlements and ledges get smooth tiles instead of bare studs.
 *  - An empty baseplate becomes a landscaped base: raised plate patches in a second ground colour,
 *    a tiled path from each front door to the edge, tufts of grass, flowers, stones and rocks.
 *
 * Everything here is a real, separate part (plates, tiles, plant pieces) placed on studs, so the parts
 * list, the booklet and the 3D view all include it. It only uses the pieces left in the size budget.
 */
import { indexElements, key, rng, type Assembled, type Baseplate, type Element, type Frame, type Zone } from "./design";
import { extraDef, extraPieceCount, footprint, PLATE_SIZES, type Extra } from "./extras";
import { isTrans } from "./catalog";

const TILE_LENS = [8, 6, 4, 3, 2, 1];

interface Palette {
  patch: string[];
  path: string;
  stone: string;
  flora: boolean;
  flowers: string[];
  water?: string;
}

function paletteFor(base: string): Palette | null {
  switch (base) {
    case "green": return { patch: ["bright green", "dark green"], path: "tan", stone: "light gray", flora: true, flowers: ["red", "yellow", "white", "bright pink"] };
    case "bright green": return { patch: ["green", "lime"], path: "tan", stone: "light gray", flora: true, flowers: ["red", "yellow", "white", "medium lavender"] };
    case "dark green": return { patch: ["green", "olive green"], path: "dark tan", stone: "dark gray", flora: true, flowers: ["yellow", "white"] };
    case "lime": return { patch: ["bright green", "yellow"], path: "tan", stone: "light gray", flora: true, flowers: ["red", "white"] };
    case "tan": return { patch: ["dark tan", "tan"], path: "light gray", stone: "dark tan", flora: false, flowers: [] };
    case "dark tan": return { patch: ["tan", "reddish brown"], path: "tan", stone: "dark gray", flora: false, flowers: [] };
    case "white": return { patch: ["white", "light gray"], path: "light gray", stone: "light gray", flora: false, flowers: [] };
    case "blue": case "dark blue": case "medium azure": case "dark azure": case "medium blue":
      return { patch: [], path: "tan", stone: "dark gray", flora: false, flowers: [], water: base === "medium azure" ? "white" : "medium azure" };
    case "reddish brown": case "dark brown": return { patch: ["dark brown", "reddish brown"], path: "dark tan", stone: "dark gray", flora: false, flowers: [] };
    default: return null; // streets, space, floors: leave as designed
  }
}

export interface DressResult {
  extras: Extra[];
  /** Index groups (into the returned list) for instruction steps, with labels. */
  steps: { label: string; ids: number[] }[];
}

/**
 * @param budget pieces we may add
 * @param seed  keeps the dressing the same for the same design
 */
export function dressModel(elements: Element[], extras: Extra[], frames: Frame[], baseplate: Baseplate | null, budget: number, seed: number, zones: Zone[] = []): DressResult {
  const out: Extra[] = [];
  const steps: DressResult["steps"] = [];
  if (budget <= 0) return { extras: out, steps };
  const a = indexElements(elements, frames);
  const capBudget = Math.floor(budget * (baseplate ? 0.45 : 1));
  const caps = tileCaps(a, extras, Math.min(capBudget, 90), zones.filter((z) => z.finish === "smooth"));
  let used = caps.reduce((s, e) => s + extraPieceCount(e), 0);
  if (baseplate) {
    const ground = landscape(a, extras, baseplate, Math.min(budget - used, 160), seed);
    if (ground.length) {
      const ids: number[] = [];
      for (const e of ground) { ids.push(out.length); out.push(e); }
      steps.push({ label: "Landscaping", ids });
      used += ground.reduce((s, e) => s + extraPieceCount(e), 0);
    }
  }
  if (caps.length) {
    const ids: number[] = [];
    for (const e of caps) { ids.push(out.length); out.push(e); }
    steps.push({ label: "Finishing touches", ids });
  }
  return { extras: out, steps };
}

/** Footprint cells of placed parts, with the height (plates) of their base and top. */
function extraCells(extras: Extra[]) {
  const m = new Map<string, { z0: number; z1: number }[]>();
  for (const e of extras) {
    const [w, d] = footprint(e);
    const z1 = e.z + extraDef(e.t).plates(e);
    for (let x = e.x; x < e.x + w; x++)
      for (let y = e.y; y < e.y + d; y++) {
        const k = `${x},${y}`;
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push({ z0: e.z, z1 });
      }
  }
  return m;
}

// ------------------------------------------------------------------------------------------------
// Tiles on thin tops (walls, battlements, ledges, stepped terraces)
// ------------------------------------------------------------------------------------------------

function tileCaps(a: Assembled, extras: Extra[], budget: number, smooth: Zone[] = []): Extra[] {
  if (budget <= 0) return [];
  const { elements, owner, info } = a;
  const xc = extraCells(extras);
  // exposed stud surfaces: column (x,y) -> top layer + colour
  const surf = new Map<string, { z: number; c: string }>();
  for (const [k, i] of owner) {
    const [x, y, z] = k.split(",").map(Number);
    if (owner.has(key(x, y, z + 1)) || info.has(k)) continue;
    const e = elements[i];
    if (e.kind !== "brick" || isTrans(e.color) || z < 1) continue;
    // something placed on (or reaching down to) this surface?
    const top = (z + 1) * 3;
    if ((xc.get(`${x},${y}`) ?? []).some((c) => c.z1 > top - 0.01 && c.z0 <= top + 0.01)) continue;
    const cur = surf.get(`${x},${y}`);
    if (!cur || cur.z < z) surf.set(`${x},${y}`, { z, c: e.color });
  }
  const at = (x: number, y: number, z: number) => surf.get(`${x},${y}`)?.z === z;
  const thin = new Map<string, "x" | "y">();
  for (const [c, s] of surf) {
    const [x, y] = c.split(",").map(Number);
    const nx = at(x - 1, y, s.z) || at(x + 1, y, s.z);
    const ny = at(x, y - 1, s.z) || at(x, y + 1, s.z);
    if (!ny) thin.set(c, "x"); // a wall running along x (nothing beside it in y)
    else if (!nx) thin.set(c, "y");
  }
  const out: Extra[] = [];
  const done = new Set<string>();
  // smooth-finish zones (vehicles, aircraft): every bare top gets tiles, 2x2 where they fit
  const inSmooth = (x: number, y: number) => smooth.some((z) => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1);
  const sm = [...surf.keys()].filter((c) => !thin.has(c) && inSmooth(...(c.split(",").map(Number) as [number, number])));
  const smSet = new Set(sm);
  for (const c of sm.map((c) => c.split(",").map(Number) as [number, number]).sort((p, q) => p[1] - q[1] || p[0] - q[0])) {
    if (out.length >= budget) break;
    const [x, y] = c;
    if (done.has(`${x},${y}`)) continue;
    const s = surf.get(`${x},${y}`)!;
    const same = (xx: number, yy: number) => smSet.has(`${xx},${yy}`) && !done.has(`${xx},${yy}`) && surf.get(`${xx},${yy}`)!.z === s.z && surf.get(`${xx},${yy}`)!.c === s.c;
    if (same(x + 1, y) && same(x, y + 1) && same(x + 1, y + 1)) {
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) done.add(`${x + dx},${y + dy}`);
      out.push({ t: "path tile", x, y, z: (s.z + 1) * 3, r: 0, c: s.c, g: "finish" });
      continue;
    }
    let run = 0;
    while (run < 8 && same(x + run, y)) run++;
    const len = TILE_LENS.find((l) => l <= run) ?? 1;
    for (let i = 0; i < len; i++) done.add(`${x + i},${y}`);
    out.push({ t: "tile", x, y, z: (s.z + 1) * 3, r: 0, n: len, c: s.c, g: "finish" });
  }
  const cells = [...thin.keys()].map((c) => c.split(",").map(Number) as [number, number]).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  for (const [x, y] of cells) {
    if (out.length >= budget) break;
    const c0 = `${x},${y}`;
    if (done.has(c0)) continue;
    const dir = thin.get(c0)!;
    const s = surf.get(c0)!;
    // run length along the wall
    let run = 0;
    for (;;) {
      const cx = dir === "x" ? x + run : x, cy = dir === "y" ? y + run : y;
      const ck = `${cx},${cy}`;
      const t = surf.get(ck);
      if (done.has(ck) || thin.get(ck) !== dir || !t || t.z !== s.z || t.c !== s.c) break;
      run++;
      if (run >= 8) break;
    }
    const len = TILE_LENS.find((l) => l <= run) ?? 1;
    for (let i = 0; i < len; i++) done.add(dir === "x" ? `${x + i},${y}` : `${x},${y + i}`);
    out.push({ t: "tile", x, y, z: (s.z + 1) * 3, r: dir === "x" ? 0 : 1, n: len, c: s.c, g: "finish" });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Landscaping on the baseplate
// ------------------------------------------------------------------------------------------------

function landscape(a: Assembled, extras: Extra[], bp: Baseplate, budget: number, seed: number): Extra[] {
  const pal = paletteFor(bp.color);
  if (!pal || budget < 6) return [];
  const N = bp.size;
  const R = rng(seed * 2654435761 + 17);
  const ground = new Set<string>(); // something stands on the baseplate here
  const column = new Set<string>(); // anything at all above this stud
  for (const k of a.owner.keys()) {
    const [x, y, z] = k.split(",").map(Number);
    column.add(`${x},${y}`);
    if (z === 0) ground.add(`${x},${y}`);
  }
  for (const f of a.frames ?? [])
    for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.d; y++) { column.add(`${x},${y}`); if (f.z === 0) ground.add(`${x},${y}`); }
  for (const e of extras) {
    const [w, d] = footprint(e);
    for (let x = e.x; x < e.x + w; x++)
      for (let y = e.y; y < e.y + d; y++) {
        column.add(`${x},${y}`);
        if (e.z < 3) ground.add(`${x},${y}`);
      }
  }
  // a clear ring around minifigures and props so they don't end up half on a patch
  const near = new Set<string>();
  for (const e of extras) {
    if (e.z >= 3) continue;
    const [w, d] = footprint(e);
    for (let x = e.x - 1; x <= e.x + w; x++) for (let y = e.y - 1; y <= e.y + d; y++) near.add(`${x},${y}`);
  }
  // flat parts (tiles, plates) only need the ground free; anything taller needs the whole column free
  const flat = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && !ground.has(`${x},${y}`);
  const free = (x: number, y: number) => flat(x, y) && !column.has(`${x},${y}`);
  const out: Extra[] = [];
  let pieces = 0;
  const take = (e: Extra) => {
    const n = extraPieceCount(e);
    if (pieces + n > budget) return false;
    out.push(e);
    pieces += n;
    const [w, d] = footprint(e);
    for (let x = e.x; x < e.x + w; x++) for (let y = e.y; y < e.y + d; y++) { ground.add(`${x},${y}`); column.add(`${x},${y}`); }
    return true;
  };

  // ---- 1. a tiled path from each front door to the nearest edge ----
  const doors = extras.filter((e) => e.t === "door" && e.z <= 3);
  for (const dr of doors.slice(0, 2)) {
    const [w, d] = footprint(dr);
    const r = dr.r % 4;
    const dx = r === 1 ? 1 : r === 3 ? -1 : 0, dy = r === 0 ? 1 : r === 2 ? -1 : 0;
    // start just outside the door, 2 studs wide
    let px = dx === 1 ? dr.x + w : dx === -1 ? dr.x - 2 : dr.x;
    let py = dy === 1 ? dr.y + d : dy === -1 ? dr.y - 2 : dr.y;
    if (dx === 0) px = dr.x + Math.floor(w / 2) - 1;
    if (dy === 0) py = dr.y + Math.floor(d / 2) - 1;
    for (let step = 0; step < N; step++) {
      if (px < 0 || py < 0 || px + 1 >= N || py + 1 >= N) break;
      const ok = flat(px, py) && flat(px + 1, py) && flat(px, py + 1) && flat(px + 1, py + 1);
      if (!ok) break;
      // stepping stones look better than a solid strip: alternate 2x2 tiles and pairs of 1x2 tiles
      if (step % 3 === 2) {
        const along = dx !== 0;
        if (!take({ t: "tile", x: px, y: py, z: 0, r: along ? 1 : 0, n: 2, c: pal.path, g: "ground" })) break;
        take({ t: "tile", x: along ? px + 1 : px, y: along ? py : py + 1, z: 0, r: along ? 1 : 0, n: 2, c: pal.path, g: "ground" });
      } else if (!take({ t: "path tile", x: px, y: py, z: 0, r: 0, c: pal.path, g: "ground" })) break;
      px += dx * 2; py += dy * 2;
    }
  }

  // ---- 2. water: ripples of tiles and a few stones ----
  if (pal.water) {
    const n = Math.min(24, Math.floor((N * N) / 60));
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const x = Math.floor(R() * (N - 3)), y = Math.floor(R() * N);
      const len = R() < 0.5 ? 2 : 3;
      let ok = true;
      for (let k = -1; k <= len; k++) for (let j = -1; j <= 1; j++) if (!free(x + k, y + j) || near.has(`${x + k},${y + j}`)) ok = false;
      if (ok) take({ t: "tile", x, y, z: 0, r: 0, n: len, c: R() < 0.6 ? pal.water : "trans clear", g: "ground" });
    }
    return out;
  }

  // ---- 3. raised patches in a second ground colour (smooth value noise) ----
  const G = 5; // noise cell size in studs
  const nodes = new Map<string, number>();
  const node = (i: number, j: number) => {
    const k = `${i},${j}`;
    if (!nodes.has(k)) nodes.set(k, R());
    return nodes.get(k)!;
  };
  const noise = (x: number, y: number) => {
    const fx = x / G, fy = y / G, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const s = (t: number) => t * t * (3 - 2 * t);
    const a0 = node(i, j) + (node(i + 1, j) - node(i, j)) * s(u);
    const a1 = node(i, j + 1) + (node(i + 1, j + 1) - node(i, j + 1)) * s(u);
    return a0 + (a1 - a0) * s(v);
  };
  const patch = new Set<string>();
  const accent = new Set<string>();
  for (let x = 0; x < N; x++)
    for (let y = 0; y < N; y++) {
      if (!flat(x, y) || near.has(`${x},${y}`)) continue;
      const n = noise(x + 0.5, y + 0.5);
      if (n > 0.64) patch.add(`${x},${y}`);
      else if (pal.patch[1] && n < 0.1) accent.add(`${x},${y}`);
    }
  const platesFrom = (cells: Set<string>, color: string, cap: number) => {
    const placed: Extra[] = [];
    const left = new Set(cells);
    const sizes = [...PLATE_SIZES].sort((p, q) => q[0] * q[1] - p[0] * p[1]);
    const ordered = [...left].map((c) => c.split(",").map(Number) as [number, number]).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    for (const [x, y] of ordered) {
      if (!left.has(`${x},${y}`) || placed.length >= cap) continue;
      for (const [w, l] of sizes) {
        for (const turn of [0, 1]) {
          const fx = turn ? w : l, fy = turn ? l : w;
          let ok = true;
          for (let i = 0; i < fx && ok; i++) for (let j = 0; j < fy; j++) if (!left.has(`${x + i},${y + j}`)) { ok = false; break; }
          if (!ok) continue;
          for (let i = 0; i < fx; i++) for (let j = 0; j < fy; j++) left.delete(`${x + i},${y + j}`);
          placed.push({ t: "plate", x, y, z: 0, r: turn, n: w * 100 + l, c: color, g: "ground" });
          break;
        }
        if (!left.has(`${x},${y}`)) break;
      }
    }
    return placed;
  };
  // keep the patches to a size the budget can carry: biggest blobs first
  const patchPlates = platesFrom(patch, pal.patch[0], Math.floor(budget * 0.35));
  const accentPlates = pal.patch[1] ? platesFrom(accent, pal.patch[1], Math.floor(budget * 0.15)) : [];
  const raised = new Set<string>();
  for (const p of [...patchPlates, ...accentPlates]) {
    if (!take(p)) break;
    const [w, d] = footprint(p);
    for (let x = p.x; x < p.x + w; x++) for (let y = p.y; y < p.y + d; y++) raised.add(`${x},${y}`);
  }

  // ---- 4. plants and stones on the patches, and along the foot of buildings ----
  const onRaised = [...raised].map((c) => c.split(",").map(Number) as [number, number]);
  for (let i = onRaised.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [onRaised[i], onRaised[j]] = [onRaised[j], onRaised[i]];
  }
  const decor = (x: number, y: number, z: number) => {
    const roll = R();
    if (pal.flora && roll < 0.55) return take({ t: "grass", x, y, z, r: Math.floor(R() * 4), c: R() < 0.7 ? "bright green" : "green", g: "ground" });
    if (pal.flora && roll < 0.78 && pal.flowers.length) return take({ t: "flowers", x, y, z, r: 0, c: pal.flowers[Math.floor(R() * pal.flowers.length)], g: "ground" });
    // a real 2x2 flower or a large-leaf plant now and then (parts library)
    if (pal.flora && roll < 0.85) return take(roll < 0.82 && pal.flowers.length
      ? { t: "part", p: "98262", x, y, z, r: 0, c: pal.flowers[Math.floor(R() * pal.flowers.length)], g: "ground" }
      : { t: "part", p: "4727", x, y, z, r: Math.floor(R() * 4), c: "green", g: "ground" });
    if (roll < 0.95) return take({ t: "round plate", x, y, z, r: 0, c: pal.stone, g: "ground" });
    return take({ t: "cheese", x, y, z, r: Math.floor(R() * 4), c: pal.stone, g: "ground" });
  };
  let n = 0;
  const want = Math.floor(onRaised.length / 6);
  for (const [x, y] of onRaised) {
    if (n >= want) break;
    // plants sit on the raised plates (z = 1 plate), never under an overhang
    if (column.has(`${x},${y}`) && !raised.has(`${x},${y}`)) continue;
    if (out.some((e) => e.z === 1 && e.x === x && e.y === y)) continue;
    if (decor(x, y, 1)) n++;
  }
  // grass and stones hugging the walls, as set designers do
  const hug: [number, number][] = [];
  for (const c of ground) {
    const [x, y] = c.split(",").map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(x + dx, y + dy) && !near.has(`${x + dx},${y + dy}`)) hug.push([x + dx, y + dy]);
  }
  let h = 0;
  for (const [x, y] of hug) {
    if (h >= 10) break;
    if (R() < 0.22 && free(x, y) && decor(x, y, 0)) h++;
  }
  // a couple of rocks in open ground
  for (let tries = 0, rocks = 0; tries < 40 && rocks < Math.max(1, Math.floor(N / 12)); tries++) {
    const x = Math.floor(R() * (N - 1)), y = Math.floor(R() * (N - 1));
    let ok = true;
    for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) if (!free(x + i, y + j) || near.has(`${x + i},${y + j}`)) ok = false;
    if (ok && take({ t: "rock", x, y, z: 0, r: Math.floor(R() * 4), c: pal.stone === "light gray" ? "dark gray" : pal.stone, g: "ground" })) rocks++;
  }
  return out;
}
