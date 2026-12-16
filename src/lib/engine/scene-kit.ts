/**
 * Shared helpers for the scene builders: the local frame of an object that can face any way,
 * zones for the instruction steps, and parts that sit inside the brick grid (windows, doors,
 * wheel sets, windscreens, headlights) and hold the bricks above them.
 */
import type { Design, Dir } from "./design";
import { footprint, type Extra } from "./extras";

const R: Record<string, number> = { "+y": 0, "+x": 1, "-y": 2, "-x": 3 };
export const rOf = (f: string) => R[f] ?? 0;
/** Local frame: u across, v forward. Turn a local direction into a world one for an object facing `f`. */
const U_OF: Record<string, Dir> = { "+y": "+x", "-y": "-x", "+x": "-y", "-x": "+y" };
const OPP: Record<Dir, Dir> = { "+x": "-x", "-x": "+x", "+y": "-y", "-y": "+y" };
function turnDir(local: Dir, f: string): Dir {
  if (local === "+y") return f as Dir;
  if (local === "-y") return OPP[f as Dir];
  if (local === "+x") return U_OF[f];
  return OPP[U_OF[f]];
}

/** Maps a local box (u, v, z) of an object facing `f`, anchored at (x, y) with local size W x L, to world. */
export class Frame3 {
  constructor(
    private x: number,
    private y: number,
    private W: number,
    private vmin: number,
    private vmax: number,
    private f: string,
  ) {}
  pt(u: number, v: number): [number, number] {
    const { x, y, W, vmin, vmax } = this;
    switch (this.f) {
      case "+y": return [x + u, y + (v - vmin)];
      case "-y": return [x + (W - 1 - u), y + (vmax - v)];
      case "+x": return [x + (v - vmin), y + (W - 1 - u)];
      default: return [x + (vmax - v), y + u];
    }
  }
  box(u0: number, u1: number, v0: number, v1: number): [number, number, number, number] {
    const a = this.pt(u0, v0), b = this.pt(u1, v1);
    return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  }
  dir(local: Dir) {
    return turnDir(local, this.f);
  }
  get r() {
    return rOf(this.f);
  }
}

/** Deterministic little variations (no randomness between runs). */
export const pick = <T,>(arr: T[], i: number) => arr[((i % arr.length) + arr.length) % arr.length];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function addExtra(d: Design, e: Extra) {
  d.extras.push(e);
}

export function zone(d: Design, g: string, label: string, x0: number, y0: number, x1: number, y1: number, finish?: "smooth") {
  const z = d.zones.find((zz) => zz.g === g);
  if (z) {
    z.x0 = Math.min(z.x0, x0); z.y0 = Math.min(z.y0, y0); z.x1 = Math.max(z.x1, x1); z.y1 = Math.max(z.y1, y1);
    if (finish) z.finish = finish;
  } else d.zones.push({ g, label, x0, y0, x1, y1, ...(finish ? { finish } : {}) });
}

/** Cut a wall opening and put a window or door in it. (x, y) is the min corner, facing out along `f`. */
export function opening(d: Design, kind: "window" | "window tall" | "door", x: number, y: number, z: number, f: string, c: string, c2: string, g: string) {
  const tmp: Extra = { t: kind, x, y, z: z * 3, r: rOf(f), c, c2, g };
  const [w, dd] = footprint(tmp);
  const h = kind === "door" ? 6 : kind === "window tall" ? 3 : 2;
  for (let xx = x; xx < x + w; xx++)
    for (let yy = y; yy < y + dd; yy++)
      for (let zz = z; zz < z + h; zz++) {
        const k = `${xx},${yy},${zz}`;
        d.cells.delete(k);
        d.voids.add(k);
      }
  d.frames.push({ x, y, z, w, d: dd, h });
  d.extras.push(tmp);
}


/**
 * Put a part that fills grid cells (a wheel set, a windscreen, a headlight brick) at (x, y), layer z,
 * `h` layers tall. Its cells are kept empty, it holds the bricks above it and sits on the studs below.
 */
export function insertPart(d: Design, e: Extra, z: number, h: number) {
  const [w, dd] = footprint(e);
  for (let xx = e.x; xx < e.x + w; xx++)
    for (let yy = e.y; yy < e.y + dd; yy++)
      for (let zz = z; zz < z + h; zz++) {
        const k = `${xx},${yy},${zz}`;
        d.cells.delete(k);
        d.voids.add(k);
      }
  d.frames.push({ x: e.x, y: e.y, z, w, d: dd, h });
  d.extras.push({ ...e, z: z * 3 });
}
