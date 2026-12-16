import { BASEPLATES, COLORS, PART_BY_ID } from "./catalog";
import { applyBlueprint, blueprintBounds, TIERS, type Blueprint, type Tier } from "./blueprint";
import { assemble, bridgeColors, check, makeColorsBuildable, indexElements, key, rng, trimStrays, type Assembled, type Baseplate, type CheckReport, type Element, type Frame, type Zone } from "./design";
import { extraDef, extraParts, footprint, type Extra } from "./extras";
import { dressModel } from "./dress";

export interface Model {
  version: 1;
  title: string;
  elements: Element[];
  baseplate: Baseplate | null;
  dims: { x: number; y: number; z: number };
  pieceCount: number;
  report: CheckReport;
  /** Element indices added in each instruction step (the baseplate, if any, is step 1 and has no indices). */
  steps: number[][];
  overBudget: boolean;
  /** Placed parts (minifigures, windows, plants, wings, spell effects), z in plates. */
  extras?: Extra[];
  /** Windows and doors in wall openings (they hold the bricks above them). */
  frames?: Frame[];
  /** Extras added in each step (parallel to `steps`). */
  stepExtras?: number[][];
  /** Sub-assembly label of each step ("House", "Dragon"...). */
  stepLabels?: string[];
  zones?: Zone[];
}

export interface PartLine {
  part: string;
  name: string;
  color: string;
  bricklinkColor: number;
  ldrawColor: number;
  qty: number;
}

const MAX_PER_STEP = 10;

/** Turn a blueprint into a checked, buildable model. Deterministic for the same input. */
export function buildModel(bp: Blueprint, tier: Tier, restarts = 24, opts: { dress?: boolean } = {}): Model {
  const baseplate: Baseplate | null = bp.baseplate ? { size: bp.baseplate.size, color: bp.baseplate.color } : null;
  let best: { key: [number, number, number]; a: ReturnType<typeof assemble> } | null = null;
  const first = applyBlueprint(bp, tier);
  const recolored = makeColorsBuildable(first);
  const bridged = bridgeColors(first, !!baseplate);
  for (let seed = 0; seed < restarts; seed++) {
    const design = seed === 0 ? first : applyBlueprint(bp, tier);
    if (seed) {
      makeColorsBuildable(design);
      for (const [k, col] of bridged) if (design.cells.has(k)) design.cells.set(k, col);
    }
    const a = assemble(design, seed ? rng(seed) : null);
    if (!a.elements.length) break;
    const c = check(a, !!baseplate);
    const k: [number, number, number] = [c.components, c.onSlopes, a.elements.length];
    if (!best || k[0] < best.key[0] || (k[0] === best.key[0] && (k[1] < best.key[1] || (k[1] === best.key[1] && k[2] < best.key[2])))) best = { key: k, a };
    if (k[0] === 1 && k[1] === 0 && seed > 6) break; // good enough
  }
  if (!best && first.extras.length) {
    // a scene with only placed parts (e.g. a squad of minifigures on a baseplate)
    best = { key: [0, 0, 0], a: { elements: [], owner: new Map(), info: new Map(), frames: [] } };
  }
  if (!best) {
    return {
      version: 1, title: bp.title, elements: [], baseplate, dims: { x: 0, y: 0, z: 0 }, pieceCount: 0,
      report: { components: 0, floating: 0, onSlopes: 0, overhangs: 0, trimmed: 0, ok: false }, steps: [], overBudget: false,
    };
  }
  const { assembled, report } = best.a.elements.length ? trimStrays(best.a, !!baseplate) : { assembled: best.a, report: { components: 0, floating: 0, onSlopes: 0, overhangs: 0, trimmed: 0, ok: true, stray: [] } };
  const elements = assembled.elements;
  const { stray: _stray, ...rep } = report;
  void _stray;
  const frames = assembled.frames ?? [];
  const placed = placeExtras(first.extras, assembled, frames, !!baseplate);
  const loose = placed.loose;
  let extras = placed.extras;
  const countPieces = (xs: Extra[]) => elements.length + (baseplate ? 1 : 0) + xs.reduce((s, e) => s + extraParts(e).reduce((t, p) => t + p.qty, 0), 0);
  // over the size budget: leave out optional garnish (window-box flowers, door lamps), last first
  for (let i = extras.length - 1; i >= 0 && countPieces(extras) > TIERS[tier].maxPieces; i--) if (extras[i].opt) extras = extras.filter((_, j) => j !== i);
  const zones = first.zones;
  const st: { steps: number[][]; stepExtras?: number[][]; stepLabels?: string[] } =
    zones.length || extras.length ? makeSceneSteps(elements, extras, zones) : { steps: makeSteps(elements), stepExtras: undefined, stepLabels: undefined };
  // set dressing: tiles on wall tops, a landscaped base (only with the pieces left in the size budget)
  if (opts.dress !== false && elements.length) {
    const left = TIERS[tier].maxPieces - countPieces(extras);
    const seed = [...bp.title].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, elements.length);
    const dressed = dressModel(elements, extras, frames, baseplate, left, seed, zones);
    if (dressed.extras.length) {
      const off = extras.length;
      extras = [...extras, ...dressed.extras];
      st.stepExtras ??= st.steps.map(() => []);
      st.stepLabels ??= st.steps.map(() => bp.title);
      for (const grp of dressed.steps)
        for (let c = 0; c < grp.ids.length; c += 12) {
          st.steps.push([]);
          st.stepExtras.push(grp.ids.slice(c, c + 12).map((i) => i + off));
          st.stepLabels.push(grp.label);
        }
    }
  }
  const dims = boundsOf(elements, baseplate, extras);
  const pieceCount = countPieces(extras);
  const comps = elements.length ? rep.components : 1;
  return {
    version: 1,
    title: bp.title,
    elements,
    baseplate,
    dims,
    pieceCount,
    report: { ...rep, components: comps, loose, recolored, ok: comps === 1 && rep.floating === 0 && rep.onSlopes === 0 && loose === 0 },
    steps: st.steps,
    overBudget: pieceCount > TIERS[tier].maxPieces,
    ...(extras.length ? { extras, frames, stepExtras: st.stepExtras, stepLabels: st.stepLabels, zones } : {}),
  };
}

/**
 * Put each placed part on whatever is under it. Parts with z = -1 drop onto the highest studs under
 * their footprint; parts with a fixed z must find studs right there. Side-mounted parts are held by
 * a side stud and inserts sit in wall openings, so neither needs studs below.
 */
function placeExtras(raw: Extra[], a: Assembled, frames: Frame[], baseplate: boolean) {
  // height (in plates) of the surface in each column and whether it has studs
  // Only the stack standing on the ground counts: parts don't land on eaves or overhangs.
  const top = new Map<string, { h: number; stud: boolean }>();
  const cols = new Set<string>();
  for (const k of a.owner.keys()) {
    const [x, y] = k.split(",").map(Number);
    cols.add(`${x},${y}`);
  }
  for (const c of cols) {
    const [x, y] = c.split(",").map(Number);
    let z = 0;
    while (a.owner.has(key(x, y, z))) z++;
    if (z === 0) continue;
    const inf = a.info.get(key(x, y, z - 1));
    top.set(c, { h: z * 3, stud: !inf || inf.stud });
  }
  for (const f of frames)
    for (let x = f.x; x < f.x + f.w; x++)
      for (let y = f.y; y < f.y + f.d; y++) {
        const c = `${x},${y}`;
        const h = (f.z + f.h) * 3;
        if (!top.has(c) || top.get(c)!.h < h) top.set(c, { h, stud: true });
      }
  const surf = (x: number, y: number) => top.get(`${x},${y}`) ?? { h: 0, stud: baseplate };
  const out: { i: number; e: Extra }[] = [];
  let loose = 0;
  // flat things first so figures can stand on them
  const order = raw.map((e, i) => i).sort((i, j) => (raw[i].t === "path tile" ? 0 : 1) - (raw[j].t === "path tile" ? 0 : 1) || i - j);
  for (const i of order) {
    const e = { ...raw[i] };
    const def = extraDef(e.t);
    const [w, d] = footprint(e);
    if (e.side || def.insert) {
      out.push({ i, e });
      continue;
    }
    const auto = e.z < 0;
    const fit = (ox: number, oy: number) => {
      let h = -1;
      for (let x = ox; x < ox + w; x++) for (let y = oy; y < oy + d; y++) h = Math.max(h, surf(x, y).h);
      const z = auto ? h : e.z;
      // studs to hold it: at least one column at the part's base with studs
      let held = false, clash = false;
      for (let x = ox; x < ox + w; x++)
        for (let y = oy; y < oy + d; y++) {
          const s = surf(x, y);
          if (s.h === z && s.stud) held = true;
          // a part given its own height (on a roof, a tower top) stands on whatever is right below it
          if (!auto && z % 3 === 0 && z > 0) {
            const k = key(x, y, z / 3 - 1), inf = a.info.get(k);
            if (a.owner.has(k) && (!inf || inf.stud)) held = true;
          }
          // must not cut into the model
          if (a.owner.has(key(x, y, Math.floor(z / 3))) && z % 3 === 0 && s.h > z) clash = true;
        }
      return { z, held, clash };
    };
    let r = fit(e.x, e.y);
    // a part that would sit on a slope or cut into the model slides to the nearest spot with studs
    if (auto && (!r.held || r.clash)) {
      search: for (let ring = 1; ring <= 2; ring++)
        for (let dx = -ring; dx <= ring; dx++)
          for (let dy = -ring; dy <= ring; dy++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
            const q = fit(e.x + dx, e.y + dy);
            if (q.held && !q.clash && e.x + dx >= 0 && e.y + dy >= 0) {
              e.x += dx; e.y += dy; r = q;
              break search;
            }
          }
    }
    e.z = r.z;
    const held = r.held;
    if (r.clash) continue;
    if (!held) loose++;
    if (e.t === "path tile") {
      for (let x = e.x; x < e.x + w; x++) for (let y = e.y; y < e.y + d; y++) top.set(`${x},${y}`, { h: e.z + 1, stud: true });
    } else if (def.studTop) {
      for (let x = e.x; x < e.x + w; x++) for (let y = e.y; y < e.y + d; y++) top.set(`${x},${y}`, { h: e.z + def.plates(e), stud: true });
    }
    out.push({ i, e });
  }
  // keep the original order for stable steps
  out.sort((p, q) => p.i - q.i);
  return { extras: out.map((o) => o.e), loose };
}

/** Steps grouped by sub-assembly (zone), each built layer by layer, placed parts added when their layer is done. */
export function makeSceneSteps(elements: Element[], extras: Extra[], zones: Zone[]) {
  const groupOf = (x: number, y: number) => {
    for (const z of zones) if (x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return z.g;
    return "";
  };
  const groups = ["", ...zones.map((z) => z.g)];
  const label = (g: string) => zones.find((z) => z.g === g)?.label ?? "Base";
  const steps: number[][] = [], stepExtras: number[][] = [], stepLabels: string[] = [];
  for (const g of groups) {
    const els = elements.map((e, i) => i).filter((i) => (zones.some((z) => z.g === g) || g === "") && groupOf(elements[i].x + elements[i].w / 2 - 0.5, elements[i].y + elements[i].d / 2 - 0.5) === g);
    const exs = extras.map((e, i) => i).filter((i) => (extras[i].g ?? "") === g || (g === "" && !zones.some((z) => z.g === extras[i].g)));
    if (!els.length && !exs.length) continue;
    const layers = new Set<number>();
    els.forEach((i) => layers.add(elements[i].z));
    exs.forEach((i) => layers.add(Math.max(0, Math.floor(extras[i].z / 3))));
    for (const z of [...layers].sort((a, b) => a - b)) {
      const ids = els.filter((i) => elements[i].z === z).sort((a, b) => elements[a].y - elements[b].y || elements[a].x - elements[b].x);
      const xs = exs.filter((i) => Math.max(0, Math.floor(extras[i].z / 3)) === z);
      if (ids.length) {
        const chunks = Math.ceil(ids.length / MAX_PER_STEP);
        const size = Math.ceil(ids.length / chunks);
        for (let c = 0; c < chunks; c++) {
          steps.push(ids.slice(c * size, (c + 1) * size));
          stepExtras.push([]);
          stepLabels.push(label(g));
        }
      }
      // windows and doors go in with their layer; figures and props a few at a time
      const inserts = xs.filter((i) => extraDef(extras[i].t).insert);
      const rest = xs.filter((i) => !extraDef(extras[i].t).insert);
      if (inserts.length) {
        if (steps.length && stepLabels[stepLabels.length - 1] === label(g) && ids.length) stepExtras[stepExtras.length - 1].push(...inserts);
        else { steps.push([]); stepExtras.push(inserts); stepLabels.push(label(g)); }
      }
      for (let c = 0; c < rest.length; c += 3) {
        steps.push([]);
        stepExtras.push(rest.slice(c, c + 3));
        stepLabels.push(label(g));
      }
    }
  }
  return { steps, stepExtras, stepLabels };
}

function boundsOf(elements: Element[], baseplate: Baseplate | null, extras: Extra[] = []) {
  let x = baseplate?.size ?? 0, y = baseplate?.size ?? 0, z = 0;
  for (const e of elements) {
    x = Math.max(x, e.x + e.w);
    y = Math.max(y, e.y + e.d);
    z = Math.max(z, e.z + 1);
  }
  for (const e of extras) {
    const [w, d] = footprint(e);
    x = Math.max(x, e.x + w);
    y = Math.max(y, e.y + d);
    z = Math.max(z, Math.ceil((e.z + extraDef(e.t).plates(e)) / 3));
  }
  return { x, y, z };
}

/** One step per layer; big layers split into chunks of up to MAX_PER_STEP parts, back to front. */
export function makeSteps(elements: Element[]): number[][] {
  const byZ = new Map<number, number[]>();
  elements.forEach((e, i) => {
    if (!byZ.has(e.z)) byZ.set(e.z, []);
    byZ.get(e.z)!.push(i);
  });
  const steps: number[][] = [];
  for (const z of [...byZ.keys()].sort((a, b) => a - b)) {
    const ids = byZ.get(z)!.sort((a, b) => elements[a].y - elements[b].y || elements[a].x - elements[b].x);
    const chunks = Math.ceil(ids.length / MAX_PER_STEP);
    const size = Math.ceil(ids.length / chunks);
    for (let c = 0; c < chunks; c++) steps.push(ids.slice(c * size, (c + 1) * size));
  }
  return steps;
}

export function partsList(model: Pick<Model, "elements" | "baseplate" | "extras">): PartLine[] {
  const counts = new Map<string, PartLine>();
  const add = (part: string, name: string, color: string, n = 1) => {
    const k = `${part}|${color}`;
    const c = COLORS[color as keyof typeof COLORS];
    const cur = counts.get(k) ?? { part, name, color, bricklinkColor: c?.bricklink ?? 0, ldrawColor: c?.ldraw ?? 0, qty: 0 };
    cur.qty += n;
    counts.set(k, cur);
  };
  if (model.baseplate) {
    const bp = BASEPLATES[model.baseplate.size];
    add(bp.part, bp.name, model.baseplate.color);
  }
  for (const e of model.elements) add(e.part, PART_BY_ID[e.part]?.name ?? e.name, e.color);
  for (const e of model.extras ?? []) for (const p of extraParts(e)) add(p.part, p.name, p.color, p.qty);
  return [...counts.values()].sort((a, b) => a.name.localeCompare(b.name) || a.color.localeCompare(b.color));
}

export { indexElements, blueprintBounds };
