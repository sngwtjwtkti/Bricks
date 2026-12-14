/**
 * Isometric renderer: draws the model as flat polygons (painter's order), so the same drawing
 * can go to SVG (web thumbnails) and PDF (instruction booklet). No browser, GPU or image library needed.
 */
import { rgbOf } from "./catalog";
import { DIRS, indexElements, key, type CellInfo, type Element, type Baseplate } from "./design";

export type RGB = [number, number, number];
export type Prim =
  | { t: "poly"; pts: [number, number][]; fill: RGB; stroke?: RGB }
  | { t: "line"; pts: [number, number][]; stroke: RGB };

export interface Drawing {
  prims: Prim[];
  width: number;
  height: number;
}

const LIP = 1 / 3;
const HS = 1.2;
const COS = Math.cos(Math.PI / 6);
const SIN = Math.sin(Math.PI / 6);
const EDGE: RGB = [45, 45, 45];

const shade = (rgb: RGB, f: number): RGB => rgb.map((c) => Math.max(0, Math.min(255, Math.round(c * f)))) as RGB;

export function heightFn(info: CellInfo | undefined) {
  if (!info) return null;
  const { dir, t, L, prof } = info;
  const sign = dir[0] === "+" ? 1 : -1;
  const front = (u: number) => t + (sign > 0 ? 1 - u : u);
  if (prof === "45") return (u: number) => (t >= 1 ? 1 : LIP + (1 - LIP) * Math.min(1, front(u)));
  if (prof === "curve") return (u: number) => LIP + (1 - LIP) * Math.sqrt(Math.max(0, 1 - (1 - front(u) / L) ** 2));
  return (u: number) => LIP + (1 - LIP) * front(u);
}

const L3: [number, number, number] = [0.45, 0.25, 1.0];
const LN = Math.hypot(...L3);
function light(nx: number, ny: number, nz: number) {
  const n = Math.hypot(nx, ny, nz);
  return Math.max(0.5, Math.min(1.18, 0.35 + (0.65 * ((nx * L3[0] + ny * L3[1] + nz * L3[2]) / n)) / (L3[2] / LN) / LN));
}

export interface RenderOptions {
  scale?: number;
  /** Only draw elements with these indices (default: all). */
  visible?: Set<number>;
  /** Draw these elements in full colour and fade the rest. */
  highlight?: Set<number>;
  baseplate?: Baseplate | null;
  showBaseplate?: boolean;
}

export function renderModel(elements: Element[], opts: RenderOptions = {}): Drawing {
  const s = opts.scale ?? 18;
  const P = (x: number, y: number, z: number): [number, number] => [(x - y) * s * COS, (x + y) * s * SIN - z * HS * s];
  const all = indexElements(elements);
  const vox = new Map<string, number>();
  for (const [k, i] of all.owner) if (!opts.visible || opts.visible.has(i)) vox.set(k, i);
  const info = all.info;
  const prims: Prim[] = [];
  const bp = opts.showBaseplate === false ? null : opts.baseplate ?? null;

  const stud = (x: number, y: number, ztop: number, rgb: RGB) => {
    const [cx, cy] = P(x + 0.5, y + 0.5, ztop);
    const rx = s * 0.43 * COS, ry = s * 0.43 * SIN, sh = s * 0.2;
    const ell = (oy: number) => {
      const pts: [number, number][] = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        pts.push([cx + rx * Math.cos(a), cy + oy + ry * Math.sin(a)]);
      }
      return pts;
    };
    // side band of the stud
    const band: [number, number][] = [];
    for (let i = 0; i <= 7; i++) {
      const a = (i / 7) * Math.PI;
      band.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    for (let i = 7; i >= 0; i--) {
      const a = (i / 7) * Math.PI;
      band.push([cx + rx * Math.cos(a), cy - sh + ry * Math.sin(a)]);
    }
    prims.push({ t: "poly", pts: band, fill: shade(rgb, 0.8) });
    prims.push({ t: "poly", pts: ell(-sh), fill: shade(rgb, 1.12), stroke: shade(rgb, 0.55) });
  };

  if (bp) {
    const rgb = rgbOf(bp.color) as RGB;
    const n = bp.size, t = -1 / 3;
    prims.push({ t: "poly", pts: [P(n, 0, t), P(n, n, t), P(n, n, 0), P(n, 0, 0)], fill: shade(rgb, 0.78), stroke: EDGE });
    prims.push({ t: "poly", pts: [P(0, n, t), P(n, n, t), P(n, n, 0), P(0, n, 0)], fill: shade(rgb, 0.62), stroke: EDGE });
    prims.push({ t: "poly", pts: [P(0, 0, 0), P(n, 0, 0), P(n, n, 0), P(0, n, 0)], fill: rgb, stroke: EDGE });
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!vox.has(key(i, j, 0))) stud(i, j, 0, rgb);
  }

  const same = (a: string, b: string) => vox.has(a) && vox.get(a) === vox.get(b);
  const full = (k: string) => vox.has(k) && !info.has(k);
  const cells = [...vox.keys()].map((k) => k.split(",").map(Number) as [number, number, number]);
  cells.sort((a, b) => a[0] + a[1] + a[2] / HS - (b[0] + b[1] + b[2] / HS) || a[2] - b[2]);

  for (const [x, y, z] of cells) {
    const k = key(x, y, z);
    const idx = vox.get(k)!;
    const e = elements[idx];
    let rgb = rgbOf(e.color) as RGB;
    if (opts.highlight && !opts.highlight.has(idx)) rgb = rgb.map((c) => Math.round(c * 0.45 + 255 * 0.55)) as RGB;
    const inf = info.get(k);
    const hf = heightFn(inf);
    const axis = inf ? inf.dir[1] : null;
    const h = (px: number, py: number) => (hf ? hf(axis === "x" ? px : py) : 1);
    const N = inf && inf.prof === "curve" ? 6 : inf ? 2 : 1;

    if (!full(key(x + 1, y, z))) {
      const top: [number, number][] = [];
      for (let v = 0; v <= N; v++) top.push(P(x + 1, y + v / N, z + h(1, v / N)));
      prims.push({ t: "poly", pts: [P(x + 1, y, z), P(x + 1, y + 1, z), ...top.slice().reverse()], fill: shade(rgb, 0.78) });
      prims.push({ t: "line", pts: [P(x + 1, y, z), P(x + 1, y + 1, z)], stroke: EDGE });
      prims.push({ t: "line", pts: top, stroke: EDGE });
      if (!same(key(x, y - 1, z), k)) prims.push({ t: "line", pts: [P(x + 1, y, z), top[0]], stroke: EDGE });
      if (!same(key(x, y + 1, z), k)) prims.push({ t: "line", pts: [P(x + 1, y + 1, z), top[top.length - 1]], stroke: EDGE });
    }
    if (!full(key(x, y + 1, z))) {
      const top: [number, number][] = [];
      for (let u = 0; u <= N; u++) top.push(P(x + u / N, y + 1, z + h(u / N, 1)));
      prims.push({ t: "poly", pts: [P(x, y + 1, z), P(x + 1, y + 1, z), ...top.slice().reverse()], fill: shade(rgb, 0.62) });
      prims.push({ t: "line", pts: [P(x, y + 1, z), P(x + 1, y + 1, z)], stroke: EDGE });
      prims.push({ t: "line", pts: top, stroke: EDGE });
      if (!same(key(x - 1, y, z), k)) prims.push({ t: "line", pts: [P(x, y + 1, z), top[0]], stroke: EDGE });
      if (!same(key(x + 1, y, z), k)) prims.push({ t: "line", pts: [P(x + 1, y + 1, z), top[top.length - 1]], stroke: EDGE });
    }
    if (!vox.has(key(x, y, z + 1)) || inf) {
      for (let i = 0; i < N; i++) {
        const a = i / N, b = (i + 1) / N;
        const q: [number, number][] = axis === "y" ? [[0, a], [1, a], [1, b], [0, b]] : [[a, 0], [b, 0], [b, 1], [a, 1]];
        const gx = axis === "x" ? (h(Math.min(1, b), 0.5) - h(a, 0.5)) / (b - a) : 0;
        const gy = axis === "y" ? (h(0.5, Math.min(1, b)) - h(0.5, a)) / (b - a) : 0;
        prims.push({ t: "poly", pts: q.map(([u, v]) => P(x + u, y + v, z + h(u, v))), fill: shade(rgb, light(-gx * HS, -gy * HS, 1)) });
      }
      const edges: [string, [number, number], [number, number]][] = [
        [key(x, y - 1, z), [0, 0], [1, 0]],
        [key(x + 1, y, z), [1, 0], [1, 1]],
        [key(x, y + 1, z), [1, 1], [0, 1]],
        [key(x - 1, y, z), [0, 1], [0, 0]],
      ];
      for (const [nb, p0, p1] of edges) {
        if (same(nb, k)) continue;
        const seg: [number, number][] = [];
        for (let i = 0; i <= N; i++) {
          const u = p0[0] + ((p1[0] - p0[0]) * i) / N, v = p0[1] + ((p1[1] - p0[1]) * i) / N;
          seg.push(P(x + u, y + v, z + h(u, v)));
        }
        prims.push({ t: "line", pts: seg, stroke: EDGE });
      }
      if ((!inf || inf.stud) && !vox.has(key(x, y, z + 1))) stud(x, y, z + 1, rgb);
    }
  }

  // normalise to a positive coordinate box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of prims) for (const [px, py] of p.pts) {
    minX = Math.min(minX, px); minY = Math.min(minY, py); maxX = Math.max(maxX, px); maxY = Math.max(maxY, py);
  }
  if (!isFinite(minX)) return { prims: [], width: 10, height: 10 };
  const pad = 6;
  for (const p of prims) p.pts = p.pts.map(([px, py]) => [px - minX + pad, py - minY + pad]);
  return { prims, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
}

const hex = (c: RGB) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const f = (n: number) => Math.round(n * 10) / 10;

export function drawingToSvg(d: Drawing, opts: { background?: string; strokeWidth?: number } = {}): string {
  const sw = opts.strokeWidth ?? 1;
  const parts: string[] = [];
  for (const p of d.prims) {
    const pts = p.pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
    if (p.t === "poly") parts.push(`<polygon points="${pts}" fill="${hex(p.fill)}"${p.stroke ? ` stroke="${hex(p.stroke)}" stroke-width="${sw * 0.7}"` : ""}/>`);
    else parts.push(`<polyline points="${pts}" fill="none" stroke="${hex(p.stroke)}" stroke-width="${sw}" stroke-linejoin="round"/>`);
  }
  const bg = opts.background ? `<rect width="100%" height="100%" fill="${opts.background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(d.width)} ${f(d.height)}" width="${f(d.width)}" height="${f(d.height)}">${bg}${parts.join("")}</svg>`;
}

/** A single part drawn alone, for parts lists. */
export function renderPartIcon(e: Element, scale = 10): Drawing {
  const solo: Element = { ...e, x: 0, y: 0, z: 0 };
  return renderModel([solo], { scale });
}

export { DIRS };
