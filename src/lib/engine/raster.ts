/**
 * Software 3D renderer: draws a model (bricks, placed parts, baseplate) to an RGBA image with
 * soft shadows, part outlines, see-through trans pieces and glowing spell effects.
 * Runs anywhere (server, tests, scripts) with no GPU or browser, for instruction steps and previews.
 */
import { isTrans, rgbOf } from "./catalog";
import type { Model } from "./build";
import { key } from "./design";
import { extraMesh } from "./extras";
import { drawRealExtra } from "./extras-real";
import { baseplateMesh, MeshBuilder, voxelMesh, type Batch } from "./mesh";

export interface RasterOptions {
  width?: number;
  height?: number;
  /** Camera turn around the model, degrees (0 = straight from the front). */
  yaw?: number;
  /** Camera height angle, degrees. */
  pitch?: number;
  /** Supersampling factor for smooth edges. */
  ss?: number;
  visible?: Set<number> | null;
  visibleExtras?: Set<number> | null;
  /** Parts drawn in full colour; everything else is faded (instruction steps). */
  highlight?: Set<number> | null;
  highlightExtras?: Set<number> | null;
  background?: [number, number, number, number] | "studio";
  shadows?: boolean;
  /** Ambient occlusion (default on). */
  ao?: boolean;
  /** How dark the silhouette line is (1 = none, default 0.72). Instruction pages use a stronger line. */
  outline?: number;
}

export interface Image {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function buildBatches(model: Pick<Model, "elements" | "baseplate" | "extras">, visible?: Set<number> | null, visibleExtras?: Set<number> | null) {
  const mb = new MeshBuilder();
  voxelMesh(mb, model.elements, visible ?? null);
  (model.extras ?? []).forEach((e, i) => {
    if (visibleExtras && !visibleExtras.has(i)) return;
    mb.owner = "x";
    mb.index = i;
    if (!drawRealExtra(mb, e)) extraMesh(mb, e, i);
  });
  if (model.baseplate) {
    const covered = new Set<string>();
    model.elements.forEach((e, i) => {
      if (e.z === 0 && (!visible || visible.has(i))) for (let x = e.x; x < e.x + e.w; x++) for (let y = e.y; y < e.y + e.d; y++) covered.add(`${x},${y}`);
    });
    baseplateMesh(mb, model.baseplate, covered);
  }
  return [...mb.batches.values()];
}

const LIGHT = norm([-0.45, 1, 0.55]); // towards the key light (upper left, in front)
const FILL = norm([0.7, 0.35, 0.4]);

export function renderImage(model: Pick<Model, "elements" | "baseplate" | "extras">, opts: RasterOptions = {}): Image {
  const W = opts.width ?? 960, Hh = opts.height ?? 720, ss = opts.ss ?? 2;
  const w = W * ss, h = Hh * ss;
  const batches = buildBatches(model, opts.visible, opts.visibleExtras);

  // ---- camera ----
  let mn: V = [Infinity, Infinity, Infinity], mx: V = [-Infinity, -Infinity, -Infinity];
  for (const b of batches)
    for (let i = 0; i < b.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], b.pos[i + k]);
        mx[k] = Math.max(mx[k], b.pos[i + k]);
      }
    }
  if (!isFinite(mn[0])) { mn = [0, 0, 0]; mx = [1, 1, 1]; }
  const C: V = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2 * 0.85, (mn[2] + mx[2]) / 2];
  const rad = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2 + 1;
  const yaw = ((opts.yaw ?? 35) * Math.PI) / 180, pitch = ((opts.pitch ?? 32) * Math.PI) / 180;
  const dist = rad * 3.2;
  const eye: V = [C[0] + dist * Math.sin(yaw) * Math.cos(pitch), C[1] + dist * Math.sin(pitch), C[2] + dist * Math.cos(yaw) * Math.cos(pitch)];
  const f = norm(sub(C, eye));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const view = (p: V): V => {
    const d = sub(p, eye);
    return [dot(d, r), dot(d, u), dot(d, f)];
  };
  // fit: project everything, then scale and centre
  let sx0 = Infinity, sx1 = -Infinity, sy0 = Infinity, sy1 = -Infinity;
  for (const b of batches)
    for (let i = 0; i < b.pos.length; i += 3) {
      const v = view([b.pos[i], b.pos[i + 1], b.pos[i + 2]]);
      const px = v[0] / v[2], py = -v[1] / v[2];
      sx0 = Math.min(sx0, px); sx1 = Math.max(sx1, px); sy0 = Math.min(sy0, py); sy1 = Math.max(sy1, py);
    }
  const scale = Math.min((w * 0.9) / (sx1 - sx0 || 1), (h * 0.88) / (sy1 - sy0 || 1));
  const ox = w / 2 - ((sx0 + sx1) / 2) * scale, oy = h / 2 - ((sy0 + sy1) / 2) * scale;

  // ---- shadow map (orthographic from the key light) ----
  const SM = 1400;
  const lf = norm([-LIGHT[0], -LIGHT[1], -LIGHT[2]]);
  const lr = norm(cross(lf, [0, 0, 1]));
  const lu = cross(lr, lf);
  let la0 = Infinity, la1 = -Infinity, lb0 = Infinity, lb1 = -Infinity;
  for (const b of batches)
    for (let i = 0; i < b.pos.length; i += 3) {
      const p: V = [b.pos[i], b.pos[i + 1], b.pos[i + 2]];
      const a = dot(p, lr), bb = dot(p, lu);
      la0 = Math.min(la0, a); la1 = Math.max(la1, a); lb0 = Math.min(lb0, bb); lb1 = Math.max(lb1, bb);
    }
  const lsc = (SM - 4) / Math.max(la1 - la0, lb1 - lb0, 1);
  const lspace = (p: V): V => [(dot(p, lr) - la0) * lsc + 2, (dot(p, lu) - lb0) * lsc + 2, dot(p, lf)];
  const shadows = opts.shadows !== false;
  const smap = new Float32Array(SM * SM).fill(Infinity);
  if (shadows)
    for (const b of batches) {
      if (isTrans(b.color)) continue;
      for (let i = 0; i < b.pos.length; i += 9) {
        const A = lspace([b.pos[i], b.pos[i + 1], b.pos[i + 2]]);
        const B = lspace([b.pos[i + 3], b.pos[i + 4], b.pos[i + 5]]);
        const Cc = lspace([b.pos[i + 6], b.pos[i + 7], b.pos[i + 8]]);
        rasterTri(A, B, Cc, SM, SM, (x, y, l0, l1, l2) => {
          const d = A[2] * l0 + B[2] * l1 + Cc[2] * l2;
          const k = y * SM + x;
          if (d < smap[k]) smap[k] = d;
        });
      }
    }
  const shadowAt = (p: V) => {
    if (!shadows) return 1;
    const q = lspace(p);
    let lit = 0, n = 0;
    for (const [dx, dy] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
      const x = Math.round(q[0] + dx), y = Math.round(q[1] + dy);
      n++;
      if (x < 0 || y < 0 || x >= SM || y >= SM) { lit++; continue; }
      if (q[2] <= smap[y * SM + x] + 0.12) lit++;
    }
    return lit / n;
  };

  // ---- buffers ----
  const zbuf = new Float32Array(w * h).fill(Infinity);
  const ids = new Int32Array(w * h).fill(-1);
  const col = new Float32Array(w * h * 3);
  const glow = new Float32Array(w * h * 3);
  // background
  const bg = opts.background ?? "studio";
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const c: [number, number, number] = bg === "studio" ? [250 - 22 * t, 247 - 24 * t, 242 - 30 * t] : [bg[0], bg[1], bg[2]];
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 3;
      col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2];
    }
  }

  const camPos = eye;
  const idOf = new Map<string, number>();
  const partId = (b: Batch) => {
    const k = `${b.owner}${b.index}`;
    if (!idOf.has(k)) idOf.set(k, idOf.size);
    return idOf.get(k)!;
  };
  const faded = (b: Batch) => {
    if (b.owner === "b") return !!(opts.highlight || opts.highlightExtras);
    if (b.owner === "e") return opts.highlight ? !opts.highlight.has(b.index) : !!opts.highlightExtras;
    return opts.highlightExtras ? !opts.highlightExtras.has(b.index) : !!opts.highlight;
  };

  const shade = (b: Batch, n: V, p: V): [number, number, number] => {
    const base = rgbOf(b.color);
    // face the camera
    const toCam = norm(sub(camPos, p));
    if (dot(n, toCam) < 0) n = [-n[0], -n[1], -n[2]];
    const diff = Math.max(0, dot(n, LIGHT));
    const fill = Math.max(0, dot(n, FILL));
    const sky = 0.5 + 0.5 * n[1];
    const sh = diff > 0 ? shadowAt([p[0] + n[0] * 0.05, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05]) : 0;
    const amb = 0.4 + 0.16 * sky;
    const lightAmt = amb + 0.62 * diff * (0.35 + 0.65 * sh) + 0.14 * fill;
    const half = norm([LIGHT[0] + toCam[0], LIGHT[1] + toCam[1], LIGHT[2] + toCam[2]]);
    const spec = Math.pow(Math.max(0, dot(n, half)), 60) * 0.45 * sh + Math.pow(Math.max(0, dot(n, half)), 8) * 0.06;
    let c = [base[0] * lightAmt + 255 * spec, base[1] * lightAmt + 255 * spec, base[2] * lightAmt + 255 * spec] as [number, number, number];
    if (b.glow) c = [base[0] * 0.75 + 70, base[1] * 0.75 + 70, base[2] * 0.75 + 70];
    if (faded(b)) {
      // earlier parts stay in their own colours, just paler, so the new parts stand out
      const g = (c[0] + c[1] + c[2]) / 3;
      c = [0.42 * (c[0] * 0.7 + g * 0.3) + 255 * 0.5, 0.42 * (c[1] * 0.7 + g * 0.3) + 255 * 0.5, 0.42 * (c[2] * 0.7 + g * 0.3) + 255 * 0.5];
    }
    return c;
  };

  type Tri = { a: V; b: V; c: V; batch: Batch; id: number };
  const transTris: (Tri & { depth: number })[] = [];
  const proj = (p: V): V => {
    const v = view(p);
    return [(v[0] / v[2]) * scale + ox, (-v[1] / v[2]) * scale + oy, v[2]];
  };

  for (const b of batches) {
    const id = partId(b);
    const trans = isTrans(b.color);
    for (let i = 0; i < b.pos.length; i += 9) {
      const a: V = [b.pos[i], b.pos[i + 1], b.pos[i + 2]];
      const bb: V = [b.pos[i + 3], b.pos[i + 4], b.pos[i + 5]];
      const c: V = [b.pos[i + 6], b.pos[i + 7], b.pos[i + 8]];
      if (trans) {
        const cen: V = [(a[0] + bb[0] + c[0]) / 3, (a[1] + bb[1] + c[1]) / 3, (a[2] + bb[2] + c[2]) / 3];
        transTris.push({ a, b: bb, c, batch: b, id, depth: view(cen)[2] });
        continue;
      }
      drawTri(a, bb, c, b, id, false);
    }
  }

  function drawTri(a: V, bb: V, c: V, b: Batch, id: number, trans: boolean) {
    const n = norm(cross(sub(bb, a), sub(c, a)));
    if (!isFinite(n[0])) return;
    const A = proj(a), B = proj(bb), Cc = proj(c);
    if (A[2] <= 0.1 || B[2] <= 0.1 || Cc[2] <= 0.1) return;
    const cen: V = [(a[0] + bb[0] + c[0]) / 3, (a[1] + bb[1] + c[1]) / 3, (a[2] + bb[2] + c[2]) / 3];
    // flat colour per triangle, shadows sampled per pixel for crisp shadow edges
    const base = shade(b, n, cen);
    const nn = dot(n, norm(sub(camPos, cen))) < 0 ? ([-n[0], -n[1], -n[2]] as V) : n;
    const lit = Math.max(0, dot(nn, LIGHT));
    const iz = [1 / A[2], 1 / B[2], 1 / Cc[2]];
    const alpha = trans ? 0.5 : 1;
    rasterTri(A, B, Cc, w, h, (x, y, l0, l1, l2) => {
      const zi = l0 * iz[0] + l1 * iz[1] + l2 * iz[2];
      const z = 1 / zi;
      const k = y * w + x;
      if (z >= zbuf[k] - (trans ? 0 : 1e-4)) return;
      // world position for the shadow lookup (perspective-correct)
      const wl0 = (l0 * iz[0]) / zi, wl1 = (l1 * iz[1]) / zi, wl2 = (l2 * iz[2]) / zi;
      const p: V = [a[0] * wl0 + bb[0] * wl1 + c[0] * wl2, a[1] * wl0 + bb[1] * wl1 + c[1] * wl2, a[2] * wl0 + bb[2] * wl1 + c[2] * wl2];
      let s = 1;
      if (lit > 0.05 && !b.glow && shadows) {
        const sh = shadowAt([p[0] + nn[0] * 0.06, p[1] + nn[1] * 0.06, p[2] + nn[2] * 0.06]);
        // darken the direct-light share where shadowed
        s = 1 - (1 - sh) * Math.min(0.55, lit * 0.6);
      }
      const k3 = k * 3;
      if (trans) {
        col[k3] = col[k3] * (1 - alpha) + base[0] * s * alpha;
        col[k3 + 1] = col[k3 + 1] * (1 - alpha) + base[1] * s * alpha;
        col[k3 + 2] = col[k3 + 2] * (1 - alpha) + base[2] * s * alpha;
      } else {
        zbuf[k] = z;
        ids[k] = id;
        col[k3] = base[0] * s;
        col[k3 + 1] = base[1] * s;
        col[k3 + 2] = base[2] * s;
      }
      if (b.glow) {
        const g = rgbOf(b.color);
        glow[k3] += g[0] * (trans ? 0.6 : 1);
        glow[k3 + 1] += g[1] * (trans ? 0.6 : 1);
        glow[k3 + 2] += g[2] * (trans ? 0.6 : 1);
      }
    });
  }

  // ---- ambient occlusion (screen space): crevices, seams and the ground under parts get darker ----
  const pxPerStud = scale / dist;
  if (opts.ao !== false) {
    const R = Math.max(2, pxPerStud * 0.32);
    const SAMPLES = 12;
    const offs: [number, number, number][] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const a = (i / SAMPLES) * Math.PI * 2 + 0.4;
      const rr = R * (0.35 + 0.65 * ((i * 7) % SAMPLES) / SAMPLES);
      offs.push([Math.round(Math.cos(a) * rr), Math.round(Math.sin(a) * rr), rr]);
    }
    const range = 0.9; // studs: occluders further in front than this don't count (no halos)
    const occ = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (ids[k] < 0) continue;
        const z = zbuf[k];
        let o = 0;
        for (const [dx, dy] of offs) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const dz = z - zbuf[yy * w + xx];
          if (dz > 0.03 && dz < range) o += 1 - dz / range;
        }
        occ[k] = o / SAMPLES;
      }
    for (let k = 0; k < w * h; k++)
      if (occ[k] > 0) {
        const f = 1 - Math.min(0.3, occ[k] * 0.6);
        const k3 = k * 3;
        col[k3] *= f; col[k3 + 1] *= f; col[k3 + 2] *= f;
      }
  }

  // ---- soft outline at the silhouette and at big depth steps only (seams come from the geometry) ----
  const edge = new Float32Array(w * h);
  const rr = Math.max(1, Math.round(ss * 0.6));
  for (let y = rr; y < h - rr; y++)
    for (let x = rr; x < w - rr; x++) {
      const k = y * w + x;
      if (ids[k] < 0) continue;
      const z = zbuf[k];
      for (const [dx, dy] of [[rr, 0], [0, rr], [-rr, 0], [0, -rr]]) {
        const k2 = (y + dy) * w + x + dx;
        if (ids[k2] < 0 || zbuf[k2] - z > Math.max(1.2, z * 0.03)) {
          edge[k] = 1;
          break;
        }
      }
    }
  const ink = opts.outline ?? 0.72;
  for (let k = 0; k < w * h; k++)
    if (edge[k]) {
      const k3 = k * 3;
      col[k3] *= ink; col[k3 + 1] *= ink; col[k3 + 2] *= ink;
    }

  // ---- see-through parts, back to front ----
  transTris.sort((p, q) => q.depth - p.depth);
  for (const t of transTris) drawTri(t.a, t.b, t.c, t.batch, t.id, true);

  // ---- glow: blur the glow buffer and add it ----
  let any = false;
  for (let i = 0; i < glow.length; i++) if (glow[i]) { any = true; break; }
  if (any) {
    const blurred = blur(glow, w, h, Math.round(7 * ss), 3);
    for (let i = 0; i < col.length; i++) col[i] += Math.min(90, blurred[i] * 0.55) + glow[i] * 0.1;
  }

  // ---- downsample ----
  // A background with alpha 0 gives a see-through picture (the site stages models on its own sky).
  const clear = bg !== "studio" && bg[3] === 0;
  const out = new Uint8ClampedArray(W * Hh * 4);
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++) {
      let r0 = 0, g0 = 0, b0 = 0, c0 = 0;
      for (let j = 0; j < ss; j++)
        for (let i = 0; i < ss; i++) {
          const q = (y * ss + j) * w + x * ss + i;
          if (clear && ids[q] < 0) continue;
          const k = q * 3;
          r0 += col[k]; g0 += col[k + 1]; b0 += col[k + 2]; c0++;
        }
      const n = clear ? Math.max(1, c0) : ss * ss;
      const o = (y * W + x) * 4;
      out[o] = tone(r0 / n); out[o + 1] = tone(g0 / n); out[o + 2] = tone(b0 / n);
      out[o + 3] = clear ? Math.round((255 * c0) / (ss * ss)) : 255;
    }
  return { width: W, height: Hh, data: out };
}

/** Soft filmic curve: lifts the mid tones (whites stay white on the shaded side, like a studio photo) and rolls off highlights. */
const TONE_K = 1.5, TONE_N = 1 - Math.exp(-TONE_K);
function tone(v: number) {
  return (255 * (1 - Math.exp((-TONE_K * Math.max(0, v)) / 255))) / TONE_N;
}

/** Scanline-free triangle fill with barycentric weights (pixel centres). */
function rasterTri(A: V, B: V, C: V, w: number, h: number, fn: (x: number, y: number, l0: number, l1: number, l2: number) => void) {
  const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
  const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
  const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  if (Math.abs(area) < 1e-9 || x0 > x1 || y0 > y1) return;
  const inv = 1 / area;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const l0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) * inv;
      const l1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) * inv;
      const l2 = 1 - l0 - l1;
      if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
      fn(x, y, l0, l1, l2);
    }
  }
}

function blur(src: Float32Array, w: number, h: number, r: number, passes: number) {
  const a = Float32Array.from(src);
  const b = new Float32Array(src.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++)
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let x = -r; x <= r; x++) acc += a[(y * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
        for (let x = 0; x < w; x++) {
          b[(y * w + x) * 3 + c] = acc / (2 * r + 1);
          acc += a[(y * w + Math.min(w - 1, x + r + 1)) * 3 + c] - a[(y * w + Math.max(0, x - r)) * 3 + c];
        }
      }
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += b[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
        for (let y = 0; y < h; y++) {
          a[(y * w + x) * 3 + c] = acc / (2 * r + 1);
          acc += b[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c] - b[(Math.max(0, y - r) * w + x) * 3 + c];
        }
      }
  }
  void key;
  return a;
}
