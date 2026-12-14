/**
 * Triangle meshes for a whole model: brick-built parts (from the voxel elements) and placed parts
 * (minifigures, plants, windows, wings...). Pure maths, no three.js, so the 3D viewer, the
 * instruction renderer and tests all draw from the same geometry.
 *
 * World units are studs: X = grid x, Y = up, Z = grid y. A brick is 1.2 tall, a plate 0.4.
 */
import { indexElements, key, type Baseplate, type Element } from "./design";
import { heightFn } from "./render";

export const H = 1.2;
export const PLATE = 0.4;
export const STUD_R = 0.3;
export const STUD_H = 0.2;

export type V3 = [number, number, number];
/** Row-major 3x4 affine matrix. */
export type M = [number, number, number, number, number, number, number, number, number, number, number, number];

export const I: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export function mul(a: M, b: M): M {
  const r = new Array(12).fill(0) as M;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j];
    r[i * 4 + 3] = a[i * 4] * b[3] + a[i * 4 + 1] * b[7] + a[i * 4 + 2] * b[11] + a[i * 4 + 3];
  }
  return r;
}
export const T = (x: number, y: number, z: number): M => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
export const S = (x: number, y = x, z = x): M => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
/** Rotation about the vertical axis (radians, counter-clockwise seen from above). */
export function RY(a: number): M {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
}
export function RX(a: number): M {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
}
export function RZ(a: number): M {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
}
export const chain = (...ms: M[]) => ms.reduce((a, b) => mul(a, b), I);
const ap = (m: M, p: V3): V3 => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
  m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
  m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
];

/** A batch of triangles in one colour that belongs to one part of the model. */
export interface Batch {
  color: string;
  /** "e" = brick-built element, "x" = placed part (extra), "b" = baseplate. */
  owner: "e" | "x" | "b";
  index: number;
  /** Flat xyz triples, 3 per triangle. */
  pos: number[];
  /** Glows a little in renders (spell effects, flames). */
  glow?: boolean;
}

export class MeshBuilder {
  batches = new Map<string, Batch>();
  owner: Batch["owner"] = "e";
  index = 0;
  m: M = I;
  glow = false;

  private batch(color: string) {
    const k = `${this.owner}|${this.index}|${color}|${this.glow ? 1 : 0}`;
    let b = this.batches.get(k);
    if (!b) this.batches.set(k, (b = { color, owner: this.owner, index: this.index, pos: [], glow: this.glow || undefined }));
    return b;
  }

  /** Run `fn` with an extra transform applied. */
  with(m: M, fn: () => void) {
    const prev = this.m;
    this.m = mul(prev, m);
    fn();
    this.m = prev;
  }

  tri(color: string, a: V3, b: V3, c: V3) {
    const p = this.batch(color).pos;
    for (const v of [a, b, c]) {
      const w = ap(this.m, v);
      p.push(w[0], w[1], w[2]);
    }
  }
  quad(color: string, a: V3, b: V3, c: V3, d: V3) {
    this.tri(color, a, b, c);
    this.tri(color, a, c, d);
  }

  /** Axis-aligned box from (x0,y0,z0) to (x1,y1,z1); `skip` leaves faces out ("top","bottom","x0","x1","z0","z1"). */
  box(color: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip: string[] = []) {
    const q = (n: string, a: V3, b: V3, c: V3, d: V3) => {
      if (!skip.includes(n)) this.quad(color, a, b, c, d);
    };
    q("top", [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
    q("bottom", [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    q("z0", [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
    q("z1", [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    q("x0", [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q("x1", [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  }

  /** Vertical frustum centred on (cx, cz), from y0 to y1, radius r0 at the bottom and r1 at the top. */
  frustum(color: string, cx: number, y0: number, cz: number, r0: number, r1: number, h: number, seg = 16, caps: [boolean, boolean] = [true, true]) {
    const y1 = y0 + h;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0: V3 = [cx + r0 * c0, y0, cz + r0 * s0], b1: V3 = [cx + r0 * c1, y0, cz + r0 * s1];
      const t0: V3 = [cx + r1 * c0, y1, cz + r1 * s0], t1: V3 = [cx + r1 * c1, y1, cz + r1 * s1];
      if (r1 > 1e-4) this.quad(color, b0, t0, t1, b1);
      else this.tri(color, b0, t0, b1);
      if (caps[1] && r1 > 1e-4) this.tri(color, [cx, y1, cz], t1, t0);
      if (caps[0] && r0 > 1e-4) this.tri(color, [cx, y0, cz], b0, b1);
    }
  }
  cyl(color: string, cx: number, y0: number, cz: number, r: number, h: number, seg = 16, caps: [boolean, boolean] = [true, true]) {
    this.frustum(color, cx, y0, cz, r, r, h, seg, caps);
  }

  /** Ellipsoid (or sphere) centred at c with radii r. */
  ellipsoid(color: string, c: V3, r: V3, seg = 14, rings = 8) {
    const pt = (i: number, j: number): V3 => {
      const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2;
      return [c[0] + r[0] * Math.sin(th) * Math.cos(ph), c[1] + r[1] * Math.cos(th), c[2] + r[2] * Math.sin(th) * Math.sin(ph)];
    };
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) this.quad(color, pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1));
  }

  /** Extruded flat polygon (in the x-z plane) from y0 to y0+h. Points counter-clockwise from above. */
  prism(color: string, pts: [number, number][], y0: number, h: number) {
    const y1 = y0 + h;
    for (let i = 1; i + 1 < pts.length; i++) {
      this.tri(color, [pts[0][0], y1, pts[0][1]], [pts[i + 1][0], y1, pts[i + 1][1]], [pts[i][0], y1, pts[i][1]]);
      this.tri(color, [pts[0][0], y0, pts[0][1]], [pts[i][0], y0, pts[i][1]], [pts[i + 1][0], y0, pts[i + 1][1]]);
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      this.quad(color, [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]);
    }
  }

  stud(color: string, cx: number, y: number, cz: number) {
    this.cyl(color, cx, y, cz, STUD_R, STUD_H, 12, [false, true]);
  }

  /** Studs on top of a w x d footprint whose min corner is (x, z), at height y. */
  studs(color: string, x: number, y: number, z: number, w: number, d: number) {
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) this.stud(color, x + i + 0.5, y, z + j + 0.5);
  }

  /** Brick-like block: box with studs on top. Size in studs and plates. */
  block(color: string, x: number, y: number, z: number, w: number, d: number, plates: number, studs = true) {
    this.box(color, x, y, z, x + w, y + plates * PLATE, z + d);
    if (studs) this.studs(color, x, y + plates * PLATE, z, w, d);
  }
}

/** Triangles for the brick-built part of a model (ported from the original viewer). */
export function voxelMesh(mb: MeshBuilder, elements: Element[], visible?: Set<number> | null) {
  const all = indexElements(elements);
  const vox = new Map<string, number>();
  for (const [k, i] of all.owner) if (!visible || visible.has(i)) vox.set(k, i);
  const P = (x: number, y: number, z: number): V3 => [x, z * H, y];
  mb.owner = "e";
  for (const [k, idx] of vox) {
    const [x, y, z] = k.split(",").map(Number);
    const e = elements[idx];
    mb.index = idx;
    const col = e.color;
    const inf = all.info.get(k);
    const hf = heightFn(inf);
    const axis = inf ? inf.dir[1] : null;
    const h = (u: number, v: number) => (hf ? hf(axis === "x" ? u : v) : 1);
    const N = inf && inf.prof === "curve" ? 6 : inf ? 2 : 1;
    const same = (kk: string) => vox.get(kk) === idx;
    const fullNb = (kk: string) => vox.has(kk) && !all.info.has(kk);
    const quad = (a: V3, b: V3, c: V3, d: V3) => mb.quad(col, a, b, c, d);

    if (!vox.has(key(x, y, z + 1)) || inf) {
      for (let s = 0; s < N; s++) {
        const a = s / N, b = (s + 1) / N;
        const q: [number, number][] = axis === "y" ? [[0, a], [0, b], [1, b], [1, a]] : [[a, 0], [a, 1], [b, 1], [b, 0]];
        const pts = q.map(([u, v]) => P(x + u, y + v, z + h(u, v)));
        quad(pts[0], pts[1], pts[2], pts[3]);
      }
      if ((!inf || inf.stud) && !vox.has(key(x, y, z + 1))) mb.stud(col, x + 0.5, (z + 1) * H, y + 0.5);
    }
    const walls: [string, [number, number], [number, number]][] = [
      [key(x, y - 1, z), [0, 0], [1, 0]],
      [key(x + 1, y, z), [1, 0], [1, 1]],
      [key(x, y + 1, z), [1, 1], [0, 1]],
      [key(x - 1, y, z), [0, 1], [0, 0]],
    ];
    for (const [nb, p0, p1] of walls) {
      if (same(nb) || fullNb(nb)) continue;
      for (let s = 0; s < N; s++) {
        const t0 = s / N, t1 = (s + 1) / N;
        const u0 = p0[0] + (p1[0] - p0[0]) * t0, v0 = p0[1] + (p1[1] - p0[1]) * t0;
        const u1 = p0[0] + (p1[0] - p0[0]) * t1, v1 = p0[1] + (p1[1] - p0[1]) * t1;
        quad(P(x + u0, y + v0, z), P(x + u0, y + v0, z + h(u0, v0)), P(x + u1, y + v1, z + h(u1, v1)), P(x + u1, y + v1, z));
      }
    }
    if (!vox.has(key(x, y, z - 1))) quad(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z));
  }
  return vox;
}

export function baseplateMesh(mb: MeshBuilder, bp: Baseplate, covered: Set<string>) {
  mb.owner = "b";
  mb.index = 0;
  const n = bp.size;
  mb.box(bp.color, 0, -0.32, 0, n, 0, n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!covered.has(`${i},${j}`)) mb.stud(bp.color, i + 0.5, 0, j + 0.5);
}
