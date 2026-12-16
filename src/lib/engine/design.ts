/**
 * Voxel design -> real bricks.
 * Grid: x and y in studs, z in brick layers (1 layer = 1 brick height = 1.2 studs).
 * Ported from the free proof builder (bricklib2.py) and kept behaviour-compatible.
 */
import { BRICKS, BRICK_SIZES, CURVE, RIDGE, SLOPE45, TRANS_BRICKS, brickAvailable, buildableBrickColor, buildableSlopeColor, isTrans, type PartKind } from "./catalog";
import type { Extra } from "./extras";

export type Dir = "+x" | "-x" | "+y" | "-y";
export const DIRS: Record<Dir, [number, number]> = { "+x": [1, 0], "-x": [-1, 0], "+y": [0, 1], "-y": [0, -1] };

export type Profile = "45" | "curve" | "ridge";

export interface CellInfo {
  dir: Dir;
  t: number; // row index from the low front edge
  L: number; // element length along dir
  prof: Profile;
  stud: boolean; // does this cell have a stud on top
}

/** One physical part in the model. */
export interface Element {
  part: string;
  name: string;
  kind: Exclude<PartKind, "baseplate">;
  color: string;
  x: number;
  y: number;
  z: number;
  w: number; // footprint along x
  d: number; // footprint along y
  dir: Dir | null;
  len?: number; // slope/curve length along dir
}

export interface Baseplate {
  size: 16 | 32;
  color: string;
}

/**
 * A window or door sitting in a wall opening: it fills the cells x..x+w-1, y..y+d-1, layers z..z+h-1,
 * is held by the studs below it and holds the bricks above it.
 */
export interface Frame {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

/** A sub-assembly of the scene (the house, the dragon, the figures...) for set-style instruction steps. */
export interface Zone {
  g: string;
  label: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** "smooth": the set dressing tiles over every bare stud on top (car bodies, aircraft). */
  finish?: "smooth";
}

export const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
export const unkey = (k: string) => k.split(",").map(Number) as [number, number, number];

export class Design {
  cells = new Map<string, string>(); // plain cells -> colour
  elements: Element[] = [];
  ecells = new Map<string, { i: number; info: CellInfo }>();
  /** Placed parts: minifigures, plants, windows, wings, spell effects... */
  extras: Extra[] = [];
  frames: Frame[] = [];
  zones: Zone[] = [];
  /** Height limit of the build volume in layers (set by the blueprint runner; builders keep roofs under it). */
  maxZ = 99;
  /** Cells kept empty (wall openings) so later shape ops don't fill them back in. */
  voids = new Set<string>();

  set(x: number, y: number, z: number, color: string) {
    if (z < 0) return;
    const k = key(x, y, z);
    if (!this.ecells.has(k) && !this.voids.has(k)) this.cells.set(k, color);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
        for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, y, z, color);
  }

  remove(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
        for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.cells.delete(key(x, y, z));
  }

  paint(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) {
    for (const [k] of this.cells) {
      const [x, y, z] = unkey(k);
      if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1))
        this.cells.set(k, color);
    }
  }

  private addElement(e: Omit<Element, "dir"> & { dir?: Dir | null }) {
    this.elements.push({ ...e, dir: e.dir ?? null });
    return this.elements.length - 1;
  }

  private profileCells(x0: number, y0: number, z: number, width: number, dir: Dir, L: number, prof: Profile, color: string, part: string, name: string, kind: "slope" | "curve") {
    const [dx, dy] = DIRS[dir];
    const cells: [number, number, number, number][] = [];
    for (let t = 0; t < L; t++)
      for (let k = 0; k < width; k++) {
        let x: number, y: number;
        if (dx) {
          x = x0 + (dx > 0 ? L - 1 - t : t);
          y = y0 + k;
        } else {
          y = y0 + (dy > 0 ? L - 1 - t : t);
          x = x0 + k;
        }
        cells.push([x, y, z, t]);
      }
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    const i = this.addElement({
      part, name, kind, color, z,
      x: Math.min(...xs), y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs) + 1, d: Math.max(...ys) - Math.min(...ys) + 1,
      dir, len: L,
    });
    for (const [x, y, zz, t] of cells) {
      const k = key(x, y, zz);
      this.cells.delete(k);
      this.ecells.set(k, { i, info: { dir, t, L, prof, stud: kind === "slope" && t === L - 1 } });
    }
    return i;
  }

  /** 45 degree slopes, 2 deep, `width` wide; (x0, y0) is the min corner; the low edge faces `dir`. */
  slope(x0: number, y0: number, z: number, width: number, dir: Dir, color: string) {
    let pos = 0;
    while (width - pos > 0) {
      let w = Math.min(4, width - pos);
      if (width - pos === 5) w = 3;
      const [ax, ay] = dir === "+x" || dir === "-x" ? [x0, y0 + pos] : [x0 + pos, y0];
      const p = SLOPE45[w];
      this.profileCells(ax, ay, z, w, dir, 2, "45", color, p.part, p.name, "slope");
      pos += w;
    }
  }

  /** Curved slopes (2 wide each), `length` 2 or 4 deep. Odd leftovers get a 45 slope. */
  curve(x0: number, y0: number, z: number, width: number, dir: Dir, color: string, length: 2 | 4 = 4) {
    let pos = 0;
    while (width - pos > 0) {
      const w = width - pos >= 2 ? 2 : 1;
      const [ax, ay] = dir === "+x" || dir === "-x" ? [x0, y0 + pos] : [x0 + pos, y0];
      if (w === 2) {
        const p = CURVE[length];
        this.profileCells(ax, ay, z, 2, dir, length, "curve", color, p.part, p.name, "curve");
      } else {
        const p = SLOPE45[1];
        this.profileCells(ax, ay, z, 1, dir, 2, "45", color, p.part, p.name, "slope");
      }
      pos += w;
    }
  }

  /** Double (ridge) slope 2 deep across `axis`, `width` long along the other axis. */
  ridge(x0: number, y0: number, z: number, width: number, axis: "x" | "y", color: string) {
    let pos = 0;
    while (width - pos > 0) {
      const w = Math.min(2, width - pos);
      const cells: [number, number, number, number][] = [];
      for (let t = 0; t < 2; t++)
        for (let k = 0; k < w; k++) cells.push(axis === "x" ? [x0 + t, y0 + pos + k, z, t] : [x0 + pos + k, y0 + t, z, t]);
      const p = RIDGE[w];
      const xs = cells.map((c) => c[0]);
      const ys = cells.map((c) => c[1]);
      const i = this.addElement({
        part: p.part, name: p.name, kind: "ridge", color, z,
        x: Math.min(...xs), y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs) + 1, d: Math.max(...ys) - Math.min(...ys) + 1,
        dir: axis === "x" ? "+x" : "+y", len: 2,
      });
      for (const [x, y, zz, t] of cells) {
        const k = key(x, y, zz);
        this.cells.delete(k);
        const dir: Dir = axis === "x" ? (t === 0 ? "-x" : "+x") : t === 0 ? "-y" : "+y";
        this.ecells.set(k, { i, info: { dir, t: 0, L: 1, prof: "ridge", stud: false } });
      }
      pos += w;
    }
  }

  /** Turn exposed top edges into slopes so organic shapes look rounder. */
  smooth(colors: string[] | null, curved = false, minZ = 1, region?: [number, number, number, number]) {
    const occupied = (k: string) => this.cells.has(k) || this.ecells.has(k);
    const inRegion = (x: number, y: number) => !region || (x >= region[0] && x <= region[1] && y >= region[2] && y <= region[3]);
    const top = (x: number, y: number, z: number) => {
      const k = key(x, y, z);
      return this.cells.has(k) && !occupied(key(x, y, z + 1)) && z >= minZ && inRegion(x, y);
    };
    for (const dir of Object.keys(DIRS) as Dir[]) {
      const [dx, dy] = DIRS[dir];
      const used = new Set<string>();
      const ordered = [...this.cells.keys()].map(unkey).sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
      for (const [x, y, z] of ordered) {
        const k = key(x, y, z);
        if (!this.cells.has(k) || used.has(k) || !top(x, y, z)) continue;
        const col = this.cells.get(k)!;
        if (colors && colors.length && !colors.includes(col)) continue;
        if (occupied(key(x + dx, y + dy, z))) continue;
        const bk = key(x - dx, y - dy, z);
        if (!top(x - dx, y - dy, z) || this.cells.get(bk) !== col || used.has(bk)) continue;
        // a slope needs studs under it to hold on to (never one hanging off the side of a step)
        const held = (sx: number, sy: number) => z === 0 || this.cells.has(key(sx, sy, z - 1)) || this.cells.has(key(sx - dx, sy - dy, z - 1));
        if (!held(x, y)) continue;
        const [px, py] = dx ? [0, 1] : [1, 0];
        const run: [number, number][] = [[x, y]];
        while (run.length < 4) {
          const [lx, ly] = run[run.length - 1];
          const nx = lx + px, ny = ly + py;
          const nbx = nx - dx, nby = ny - dy;
          if (
            top(nx, ny, z) && top(nbx, nby, z) &&
            this.cells.get(key(nx, ny, z)) === col && this.cells.get(key(nbx, nby, z)) === col &&
            !occupied(key(nx + dx, ny + dy, z)) && !used.has(key(nx, ny, z)) && !used.has(key(nbx, nby, z)) && held(nx, ny)
          ) run.push([nx, ny]);
          else break;
        }
        const allX = run.flatMap(([rx]) => [rx, rx - dx]);
        const allY = run.flatMap(([, ry]) => [ry, ry - dy]);
        const x0 = Math.min(...allX), y0 = Math.min(...allY);
        let n = run.length;
        if (curved && n >= 2) {
          n = Math.floor(n / 2) * 2;
          this.curve(x0, y0, z, n, dir, col, 2);
        } else {
          this.slope(x0, y0, z, n, dir, col);
        }
        for (const [rx, ry] of run.slice(0, n)) {
          used.add(key(rx, ry, z));
          used.add(key(rx - dx, ry - dy, z));
        }
      }
    }
  }
}

/** Seeded random numbers so builds are repeatable. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Merge plain cells into the largest bricks, alternating direction per layer for strength. */
export function toBricks(cells: Map<string, string>, rand: (() => number) | null, blocked: Set<string>) {
  const bricks: Element[] = [];
  const owner = new Map<string, number>();
  const byZ = new Map<number, [number, number][]>();
  for (const k of cells.keys()) {
    const [x, y, z] = unkey(k);
    if (!byZ.has(z)) byZ.set(z, []);
    byZ.get(z)!.push([x, y]);
  }
  // union-find over bricks, joined where one sits on another (studs), to compare tilings per layer
  const parent: number[] = [];
  const find = (i: number): number => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  for (const z of [...byZ.keys()].sort((a, b) => a - b)) {
    const cellsZ = byZ.get(z)!;
    const byRow = [...cellsZ].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const byCol = [...cellsZ].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const layer = cellsZ;
    const minX = Math.min(...layer.map((c) => c[0])), minY = Math.min(...layer.map((c) => c[1]));
    /**
     * Tile one layer greedily (biggest brick first). With `shift`, 2-wide and longer even sizes start
     * one stud later, so this layer's joints fall between the joints of the layer below: two
     * candidates per layer, and the one that ties the build together best is kept.
     */
    const tile = (shift: boolean, r: (() => number) | null, turn = false) => {
      const placed: { el: Element; fp: [number, number][] }[] = [];
      const used = new Set<string>();
      const even = (z % 2 === 0) !== turn;
      for (const [x, y] of even ? byRow : byCol) {
        if (used.has(`${x},${y}`)) continue;
        const col = cells.get(key(x, y, z))!;
        let best: { score: [number, number]; w: number; d: number; fp: [number, number][] } | null = null;
        for (const [s, l] of BRICK_SIZES) {
          // only sizes really made in this colour (long bricks and trans/metallic colours are limited)
          if (!brickAvailable(`${s}x${l}`, col)) continue;
          const flip = r ? r() < 0.3 : false;
          const orients: [number, number][] = even !== flip ? [[l, s], [s, l]] : [[s, l], [l, s]];
          for (const [w, d] of orients) {
            if (shift && ((w % 2 === 0 && (x - minX) % 2 === 0) || (d % 2 === 0 && (y - minY) % 2 === 0))) continue;
            const fp: [number, number][] = [];
            for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) fp.push([x + i, y + j]);
            if (!fp.every(([cx, cy]) => cells.get(key(cx, cy, z)) === col && !used.has(`${cx},${cy}`))) continue;
            const below = new Set<number>();
            for (const [cx, cy] of fp) {
              const b = owner.get(key(cx, cy, z - 1));
              if (b !== undefined) below.add(find(b));
              else if (blocked.has(key(cx, cy, z - 1))) below.add(-1 - cx * 1000 - cy);
            }
            const score: [number, number] = [w * d + (r ? r() * 2.5 : 0), below.size + (r ? r() : 0)];
            if (!best || score[0] > best.score[0] || (score[0] === best.score[0] && score[1] > best.score[1])) best = { score, w, d, fp };
          }
        }
        const { w, d, fp } = best!;
        const size = `${Math.min(w, d)}x${Math.max(w, d)}`;
        const def = isTrans(col) ? TRANS_BRICKS[size] : BRICKS[size];
        placed.push({ el: { part: def.part, name: def.name, kind: "brick", color: col, x, y, z, w, d, dir: null }, fp });
        for (const [cx, cy] of fp) used.add(`${cx},${cy}`);
      }
      return placed;
    };
    /**
     * Separate groups after adding a tiling of this layer: its bricks and the groups they rest on,
     * joined wherever a brick sits on a group. Fewer groups means the layer ties more of the build together.
     */
    const groups = (placed: { fp: [number, number][] }[]) => {
      const uf = new Map<string, string>();
      const f2 = (i: string): string => { while (uf.get(i) !== i) i = uf.get(i)!; return i; };
      let n = 0;
      const node = (id: string) => { if (!uf.has(id)) { uf.set(id, id); n++; } };
      placed.forEach((p, i) => {
        node(`n${i}`);
        for (const [cx, cy] of p.fp) {
          const b = owner.get(key(cx, cy, z - 1));
          if (b === undefined) continue;
          const rb = `g${find(b)}`;
          node(rb);
          const a1 = f2(`n${i}`), a2 = f2(rb);
          if (a1 !== a2) { uf.set(a1, a2); n--; }
        }
      });
      return n;
    };
    type Placed = { el: Element; fp: [number, number][] };
    const makeEl = (col: string, x: number, y: number, w: number, d: number): Placed => {
      const size = `${Math.min(w, d)}x${Math.max(w, d)}`;
      const def = isTrans(col) ? TRANS_BRICKS[size] : BRICKS[size];
      const fp: [number, number][] = [];
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) fp.push([x + i, y + j]);
      return { el: { part: def.part, name: def.name, kind: "brick", color: col, x, y, z, w, d, dir: null }, fp };
    };
    /** Biggest-first fill of a small set of same-colour cells. */
    const fillCells = (cellsIn: [number, number][], col: string): Placed[] => {
      const left = new Set(cellsIn.map(([x, y]) => `${x},${y}`));
      const out: Placed[] = [];
      for (const [x, y] of [...cellsIn].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
        if (!left.has(`${x},${y}`)) continue;
        for (const [s2, l2] of BRICK_SIZES) {
          if (!brickAvailable(`${s2}x${l2}`, col)) continue;
          const hit = ([[l2, s2], [s2, l2]] as [number, number][]).find(([w, d]) => {
            for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (!left.has(`${x + i},${y + j}`)) return false;
            return true;
          });
          if (!hit) continue;
          const pl = makeEl(col, x, y, hit[0], hit[1]);
          for (const [cx, cy] of pl.fp) left.delete(`${cx},${cy}`);
          out.push(pl);
          break;
        }
      }
      return out;
    };
    /**
     * Two touching bricks of the same colour that are not yet held together (by the layer below or
     * by each other) are re-cut so one brick crosses the joint between them, e.g. a snout or a tail
     * tip that only touched the head from the side.
     */
    const mergeSeams = (placedIn: Placed[]): Placed[] => {
      let placed = placedIn;
      for (let round = 0; round < 40; round++) {
        const at = new Map<string, number>();
        placed.forEach((p, i) => p.fp.forEach(([cx, cy]) => at.set(`${cx},${cy}`, i)));
        // groups as in groups(): bricks of this layer joined through what they rest on
        const uf = placed.map((_, i) => i);
        const f3 = (i: number): number => { while (uf[i] !== i) { uf[i] = uf[uf[i]]; i = uf[i]; } return i; };
        const viaBelow = new Map<number, number>();
        const rests = placed.map(() => false);
        placed.forEach((p, i) => p.fp.forEach(([cx, cy]) => {
          const b = owner.get(key(cx, cy, z - 1));
          if (b === undefined) return;
          rests[i] = true;
          const g = find(b);
          if (viaBelow.has(g)) uf[f3(i)] = f3(viaBelow.get(g)!); else viaBelow.set(g, i);
        }));
        let done = false;
        for (let i = 0; i < placed.length && !done; i++) {
          for (const [cx, cy] of placed[i].fp) {
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const j = at.get(`${cx + dx},${cy + dy}`);
              // only for a brick that rests on nothing (a snout, a tail step): others hold on from below
              if (j === undefined || j === i || f3(i) === f3(j) || placed[j].el.color !== placed[i].el.color || (rests[i] && rests[j])) continue;
              const col = placed[i].el.color;
              const A = new Set(placed[i].fp.map(([a, b]) => `${a},${b}`)), B = new Set(placed[j].fp.map(([a, b]) => `${a},${b}`));
              const U = [...placed[i].fp, ...placed[j].fp];
              const inU = (a: number, b: number) => A.has(`${a},${b}`) || B.has(`${a},${b}`);
              // biggest brick inside the two that covers studs of both
              let bridge: Placed | null = null;
              for (const [s2, l2] of BRICK_SIZES) {
                if (bridge || !brickAvailable(`${s2}x${l2}`, col)) continue;
                for (const [w, d] of [[l2, s2], [s2, l2]] as [number, number][]) {
                  for (const [ux, uy] of U) {
                    let okA = false, okB = false, fits = true;
                    for (let a = 0; a < w && fits; a++) for (let b = 0; b < d && fits; b++) {
                      if (!inU(ux + a, uy + b)) fits = false;
                      else if (A.has(`${ux + a},${uy + b}`)) okA = true;
                      else okB = true;
                    }
                    if (fits && okA && okB) { bridge = makeEl(col, ux, uy, w, d); break; }
                  }
                  if (bridge) break;
                }
              }
              if (!bridge) continue;
              const taken = new Set(bridge.fp.map(([a, b]) => `${a},${b}`));
              const rest = fillCells(U.filter(([a, b]) => !taken.has(`${a},${b}`)), col);
              placed = [...placed.filter((_, k) => k !== i && k !== j), bridge, ...rest];
              done = true;
              break;
            }
            if (done) break;
          }
        }
        if (!done) break;
      }
      return placed;
    };
    let chosen = tile(false, rand);
    if (z > 0 && layer.length >= 4) {
      // try joints shifted and bricks turned the other way; keep whichever ties the most together
      let g0 = groups(chosen);
      if (g0 > 1) {
        for (const [sh, tn] of [[true, false], [false, true], [true, true]] as const) {
          const alt = tile(sh, rand, tn);
          const g1 = groups(alt);
          if (g1 < g0 || (g1 === g0 && alt.length < chosen.length)) { chosen = alt; g0 = g1; }
        }
      } else {
        const alt = tile(true, rand);
        if (groups(alt) === 1 && alt.length < chosen.length) chosen = alt;
      }
    }
    if (z > 0) chosen = mergeSeams(chosen);
    for (const { el, fp } of chosen) {
      const id = bricks.length;
      bricks.push(el);
      parent.push(id);
      for (const [cx, cy] of fp) {
        owner.set(key(cx, cy, z), id);
        const b = owner.get(key(cx, cy, z - 1));
        if (b !== undefined) parent[find(b)] = find(id);
      }
    }
  }
  return { bricks, owner };
}

export interface Assembled {
  elements: Element[];
  owner: Map<string, number>; // cell -> element index
  info: Map<string, CellInfo>; // cells of sloped elements
  frames?: Frame[];
}

/**
 * Swap any colour a part isn't made in for the nearest colour it is made in.
 * Returns how many cells / parts changed colour (reported to staff).
 */
export function makeColorsBuildable(design: Design): number {
  let changed = 0;
  for (const [k, c] of design.cells) {
    const ok = buildableBrickColor(c);
    if (ok !== c) { design.cells.set(k, ok); changed++; }
  }
  for (const e of design.elements) {
    const ok = buildableSlopeColor(e.part, e.color);
    if (ok !== e.color) { e.color = ok; changed++; }
  }
  return changed;
}

export function assemble(design: Design, rand: (() => number) | null = null): Assembled {
  const blocked = new Set(design.ecells.keys());
  const { bricks, owner } = toBricks(design.cells, rand, blocked);
  const n = bricks.length;
  const elements = [...bricks, ...design.elements.map((e) => ({ ...e }))];
  const info = new Map<string, CellInfo>();
  for (const [k, { i, info: inf }] of design.ecells) {
    owner.set(k, n + i);
    info.set(k, inf);
  }
  return { elements, owner, info, frames: design.frames };
}

/** Cells and slope info of one element, rebuilt from its stored fields. */
export function elementCells(e: Element): { x: number; y: number; z: number; info: CellInfo | null }[] {
  const out: { x: number; y: number; z: number; info: CellInfo | null }[] = [];
  for (let x = e.x; x < e.x + e.w; x++)
    for (let y = e.y; y < e.y + e.d; y++) {
      let info: CellInfo | null = null;
      if (e.kind === "slope" || e.kind === "curve") {
        const dir = e.dir!;
        const L = e.len ?? (dir[1] === "x" ? e.w : e.d);
        const along = dir[1] === "x" ? x - e.x : y - e.y;
        const t = dir[0] === "+" ? L - 1 - along : along;
        info = { dir, t, L, prof: e.kind === "curve" ? "curve" : "45", stud: e.kind === "slope" && t === L - 1 };
      } else if (e.kind === "ridge") {
        const axis = e.dir === "+x" ? "x" : "y";
        const t = axis === "x" ? x - e.x : y - e.y;
        const dir: Dir = axis === "x" ? (t === 0 ? "-x" : "+x") : t === 0 ? "-y" : "+y";
        info = { dir, t: 0, L: 1, prof: "ridge", stud: false };
      }
      out.push({ x, y, z: e.z, info });
    }
  return out;
}

/** Rebuild owner/info maps from a stored element list. */
export function indexElements(elements: Element[], frames?: Frame[]): Assembled {
  const owner = new Map<string, number>();
  const info = new Map<string, CellInfo>();
  elements.forEach((e, i) => {
    for (const c of elementCells(e)) {
      const k = key(c.x, c.y, c.z);
      owner.set(k, i);
      if (c.info) info.set(k, c.info);
    }
  });
  return { elements, owner, info, frames };
}

export interface CheckReport {
  components: number;
  floating: number;
  onSlopes: number;
  overhangs: number;
  trimmed: number;
  /** Placed parts (minifigures, props) with no studs under them. */
  loose?: number;
  /** Parts of 2+ studs held by a single stud with nothing on top clamping them (they can swivel). */
  weakJoints?: number;
  /** Cells / parts moved to the nearest colour that part is really made in. */
  recolored?: number;
  ok: boolean;
}

/**
 * Stability check: parts connect through studs (a part on top of another part's stud).
 * The model must be one connected group, standing on the ground or baseplate, with nothing on sloped faces.
 */
export function check(a: Assembled, baseplate: boolean): CheckReport & { stray: number[] } {
  const { elements, owner, info } = a;
  const frames = a.frames ?? [];
  const n = elements.length;
  // frames (windows, doors) are extra nodes after the elements
  const parent = [...elements.map((_, i) => i), ...frames.map((_, i) => n + i)];
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  let onSlopes = 0;
  for (const [k, b] of owner) {
    const [x, y, z] = unkey(k);
    const above = owner.get(key(x, y, z + 1));
    if (above === undefined) continue;
    const inf = info.get(k);
    if (!inf || inf.stud) parent[find(above)] = find(b);
    else onSlopes++;
  }
  const groundFrames: number[] = [];
  frames.forEach((f, fi) => {
    const node = n + fi;
    for (let x = f.x; x < f.x + f.w; x++)
      for (let y = f.y; y < f.y + f.d; y++) {
        const below = owner.get(key(x, y, f.z - 1));
        if (below !== undefined && (!info.get(key(x, y, f.z - 1)) || info.get(key(x, y, f.z - 1))!.stud)) parent[find(node)] = find(below);
        const above = owner.get(key(x, y, f.z + f.h));
        if (above !== undefined) parent[find(above)] = find(node);
      }
    if (f.z === 0) groundFrames.push(node);
  });
  if (baseplate) {
    const ground = [...elements.map((e, i) => (e.z === 0 ? i : -1)).filter((i) => i >= 0), ...groundFrames];
    for (const g of ground.slice(1)) parent[find(g)] = find(ground[0]);
  }
  const counts = new Map<number, number>();
  elements.forEach((_, i) => counts.set(find(i), (counts.get(find(i)) ?? 0) + 1));
  const grounded = new Set([...elements.map((e, i) => (e.z === 0 ? find(i) : -1)).filter((r) => r >= 0), ...groundFrames.map((g) => find(g))]);
  // The main build is the biggest group that stands on the ground (or the biggest group if none does).
  let main = -1, mainSize = -1;
  for (const [r, c] of counts) {
    const better = grounded.has(r) && !grounded.has(main) ? true : grounded.has(r) === grounded.has(main) && c > mainSize;
    if (main === -1 || better) { main = r; mainSize = c; }
  }
  const floating = elements.filter((_, i) => !grounded.has(find(i))).length;
  const stray = elements.map((_, i) => i).filter((i) => find(i) !== main);

  // Overhang check: a column of cells sticking out more than 3 studs from anything below it.
  let overhangs = 0;
  for (const [k] of owner) {
    const [x, y, z] = unkey(k);
    if (z === 0 || owner.has(key(x, y, z - 1))) continue;
    let supported = false;
    for (let r = 1; r <= 3 && !supported; r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]])
        if (owner.has(key(x + dx, y + dy, z - 1))) { supported = true; break; }
    if (!supported) overhangs++;
  }
  // Weak joints: a part of 2+ cells connected by exactly one stud in total (below and above).
  const contacts = new Array(n).fill(0);
  for (const [k, b] of owner) {
    const [x, y, z] = unkey(k);
    const above = owner.get(key(x, y, z + 1));
    if (above === undefined || above === b) continue;
    const inf = info.get(k);
    if (inf && !inf.stud) continue;
    contacts[b]++;
    contacts[above]++;
  }
  let weakJoints = 0;
  elements.forEach((e, i) => {
    if (e.w * e.d >= 2 && e.z > 0 && contacts[i] === 1) weakJoints++;
  });
  const components = counts.size;
  return { components, floating, onSlopes, overhangs, trimmed: 0, weakJoints, stray, ok: components === 1 && floating === 0 && onSlopes === 0 };
}

/** Drop parts that aren't attached to the main build (repeat until stable). */
export function trimStrays(a: Assembled, baseplate: boolean) {
  let trimmed = 0;
  let cur = a;
  for (let round = 0; round < 5; round++) {
    const chk = check(cur, baseplate);
    const drop = new Set(chk.stray);
    // also drop anything that isn't grounded at all
    if (!drop.size && chk.floating === 0) break;
    if (!drop.size) break;
    trimmed += drop.size;
    cur = indexElements(cur.elements.filter((_, i) => !drop.has(i)), cur.frames);
  }
  const final = check(cur, baseplate);
  return { assembled: cur, report: { ...final, trimmed } as CheckReport & { stray: number[] } };
}

/**
 * Where two touching areas of different colours never share a brick, the parts on one side end up
 * held by nothing (for example a two-tone neck built from two thin columns). Real builders fix this by
 * letting one colour run a stud further on one layer so a brick can bridge the seam. This does the same:
 * it recolours the cells of loose parts that touch the main build, one layer at a time, and keeps a
 * change only when fewer parts are left loose. Returns the cells it changed so other attempts can reuse them.
 */
export function bridgeColors(design: Design, baseplate: boolean, rounds = 10): Map<string, string> {
  const changed = new Map<string, string>();
  let a = assemble(design, null);
  let c = check(a, baseplate);
  for (let round = 0; round < rounds && c.stray.length; round++) {
    const stray = new Set(c.stray);
    // candidate cells: a cell of a loose brick right next to a plain cell of the main build
    const byLayer = new Map<number, Map<string, string>>();
    for (const i of c.stray) {
      const e = a.elements[i];
      if (e.kind !== "brick") continue;
      for (let x = e.x; x < e.x + e.w; x++)
        for (let y = e.y; y < e.y + e.d; y++) {
          const k = key(x, y, e.z);
          if (!design.cells.has(k)) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nk = key(x + dx, y + dy, e.z);
            const o = a.owner.get(nk);
            const col = design.cells.get(nk);
            if (o === undefined || stray.has(o) || col === undefined || col === design.cells.get(k)) continue;
            if (!byLayer.has(e.z)) byLayer.set(e.z, new Map());
            byLayer.get(e.z)!.set(k, col);
            break;
          }
        }
    }
    if (!byLayer.size) break;
    // try layers with the most touching cells first; keep the first that helps
    const layers = [...byLayer.entries()].sort((p, q) => q[1].size - p[1].size).slice(0, 4);
    let improved = false;
    for (const [, cells] of layers) {
      const old = new Map([...cells.keys()].map((k) => [k, design.cells.get(k)!]));
      for (const [k, col] of cells) design.cells.set(k, col);
      const a2 = assemble(design, null);
      const c2 = check(a2, baseplate);
      if (c2.stray.length < c.stray.length) {
        for (const [k, col] of cells) changed.set(k, col);
        a = a2;
        c = c2;
        improved = true;
        break;
      }
      for (const [k, col] of old) design.cells.set(k, col);
    }
    if (!improved) break;
  }
  return changed;
}
