/**
 * Reads a photo of a person into a figure: hair style, length and colour, skin tone, facial hair,
 * glasses, expression, top (colour, jacket, shirt, tie, stripes, sleeves) and legs.
 *
 * It works only on what two free on-device models give it, so it runs in the browser and the photo
 * never leaves the device:
 *   - a face mesh (MediaPipe Face Landmarker: 478 points plus 52 expression scores), and
 *   - a person mask (MediaPipe Selfie Multiclass: background, hair, body skin, face skin, clothes, other).
 * This file has no browser code, so the same analysis is tested in Node on the same model outputs.
 */
import { COLORS } from "../engine/catalog";
import type { FigureSpec } from "../figure";

export const CLS = { background: 0, hair: 1, bodySkin: 2, faceSkin: 3, clothes: 4, other: 5 } as const;

export interface PhotoFace {
  /** Normalised [x, y, z] points (0..1 of the image), MediaPipe face mesh order. */
  points: number[][];
  /** Expression scores 0..1 by MediaPipe blendshape name. */
  blend: Record<string, number>;
}

export interface PhotoInput {
  w: number;
  h: number;
  /** RGBA pixels, w*h*4. */
  rgba: ArrayLike<number>;
  /** Class per pixel, w*h (see CLS). */
  mask: ArrayLike<number>;
  faces: PhotoFace[];
}

export interface Reading {
  what: string;
  value: string;
  /** 0..1: how sure the reading is. Below 0.5 the page says "best guess". */
  sure: number;
}

export interface PhotoResult {
  ok: boolean;
  /** Plain reason when no face was found. */
  problem?: string;
  match: Partial<FigureSpec>;
  readings: Reading[];
  /** Numbers behind the readings, for tests and tuning. */
  debug: Record<string, number | string>;
}

// ---------------------------------------------------------------------------------------------
// colour helpers

type RGB = [number, number, number];
type Lab = [number, number, number];

function srgbToLinear(c: number) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
export function toLab([r, g, b]: RGB): Lab {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const chroma = (l: Lab) => Math.hypot(l[1], l[2]);
const hueDeg = (l: Lab) => ((Math.atan2(l[2], l[1]) * 180) / Math.PI + 360) % 360;

/** Distance in Lab with a lighter weight on lightness (photos vary in light far more than in hue). */
function dist(a: Lab, b: Lab, wl = 0.6) {
  // split the colour difference into chroma and hue: a camera changes chroma far more than hue
  const ca = Math.hypot(a[1], a[2]), cb = Math.hypot(b[1], b[2]);
  const dC = ca - cb;
  const dab2 = (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const dH2 = Math.max(0, dab2 - dC * dC);
  return Math.sqrt(((a[0] - b[0]) * wl) ** 2 + (dC * 0.7) ** 2 + dH2 * 1.3);
}

const catalogLab = (c: string): Lab => toLab((COLORS as Record<string, { rgb: readonly number[] }>)[c].rgb as unknown as RGB);

/**
 * Photo-typical colours for each figure colour. A photo of brown hair is far darker and duller than
 * a brown plastic piece, so hair and skin are matched against how they look in photos, not against
 * the plastic colour.
 */
const HAIR_ANCHORS: [string, RGB][] = [
  ["black", [22, 20, 22]], ["black", [35, 30, 30]],
  ["dark brown", [52, 38, 30]], ["dark brown", [65, 45, 35]],
  ["reddish brown", [88, 52, 34]], ["reddish brown", [105, 65, 45]],
  ["medium brown", [118, 88, 65]], ["medium brown", [135, 100, 75]],
  ["medium nougat", [160, 118, 80]],
  ["dark orange", [150, 72, 38]], ["dark orange", [175, 90, 50]], ["dark orange", [120, 55, 30]],
  ["tan", [190, 155, 105]], ["dark tan", [150, 130, 100]],
  ["bright light yellow", [225, 200, 145]], ["bright light yellow", [240, 220, 170]],
  ["light gray", [165, 162, 160]], ["light gray", [140, 138, 136]], ["dark gray", [90, 88, 88]],
  ["white", [225, 225, 222]], ["white", [245, 244, 240]],
];
const SKIN_ANCHORS: [string, RGB][] = [
  ["light nougat", [245, 212, 195]], ["light nougat", [232, 190, 168]], ["light nougat", [222, 182, 160]],
  ["nougat", [205, 150, 118]], ["nougat", [190, 135, 105]],
  ["medium nougat", [172, 120, 88]], ["medium nougat", [160, 110, 80]],
  ["medium brown", [135, 92, 66]], ["medium brown", [120, 80, 58]],
  ["reddish brown", [98, 62, 44]], ["reddish brown", [85, 55, 40]],
  ["dark brown", [62, 42, 32]], ["dark brown", [45, 32, 26]],
];
/** Colours a top or trousers can be (solid, everyday catalogue colours). */
const CLOTH_POOL = [
  "white", "black", "light gray", "dark gray", "red", "dark red", "blue", "dark blue", "medium blue", "medium azure", "dark azure",
  "yellow", "orange", "dark orange", "bright green", "green", "dark green", "sand green", "olive green", "lime", "tan", "dark tan",
  "reddish brown", "dark brown", "medium nougat", "bright pink", "dark purple", "medium lavender", "light nougat",
];
/** Clothes in photos are seen a little darker and duller than the plastic, so lift them before matching. */
function liftCloth([L, a, b]: Lab): Lab {
  // dark cloth loses most of its colour on camera, so give it back more
  const k = L < 40 ? 1.6 : L < 60 ? 1.25 : 1.1;
  return [Math.min(100, L * 1.06 + 3), a * k, b * k];
}

function nearestAnchor(lab: Lab, anchors: [string, RGB][], wl: number) {
  let best = anchors[0][0], bd = Infinity;
  for (const [name, rgb] of anchors) {
    const d = dist(lab, toLab(rgb), wl);
    if (d < bd) { bd = d; best = name; }
  }
  return { name: best, d: bd };
}
function nearestCatalog(lab: Lab, pool: readonly string[], wl = 0.9) {
  let best = pool[0], bd = Infinity;
  for (const c of pool) {
    const d = dist(lab, catalogLab(c), wl);
    if (d < bd) { bd = d; best = c; }
  }
  return { name: best, d: bd };
}

/** Median of Lab values, channel by channel, after dropping the darkest and lightest tails. */
function robustLab(labs: Lab[], lo = 0.15, hi = 0.85): Lab | null {
  if (!labs.length) return null;
  const s = [...labs].sort((p, q) => p[0] - q[0]);
  const part = s.slice(Math.floor(s.length * lo), Math.max(Math.floor(s.length * lo) + 1, Math.ceil(s.length * hi)));
  const med = (i: 0 | 1 | 2) => {
    const v = part.map((p) => p[i]).sort((x, y) => x - y);
    return v[Math.floor(v.length / 2)];
  };
  return [med(0), med(1), med(2)];
}

/** Simple k-means in Lab: returns clusters biggest first. */
function kmeans(labs: Lab[], k: number, iters = 12): { c: Lab; n: number; members: number[] }[] {
  if (!labs.length) return [];
  const step = Math.max(1, Math.floor(labs.length / 4000));
  const pts = labs.filter((_, i) => i % step === 0);
  const sorted = [...pts].sort((a, b) => a[0] - b[0]);
  let cents: Lab[] = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)]);
  let assign = new Array(pts.length).fill(0);
  for (let it = 0; it < iters; it++) {
    assign = pts.map((p) => {
      let bi = 0, bd = Infinity;
      cents.forEach((c, i) => { const d = dist(p, c, 1); if (d < bd) { bd = d; bi = i; } });
      return bi;
    });
    cents = cents.map((c, i) => {
      const m = pts.filter((_, j) => assign[j] === i);
      if (!m.length) return c;
      return [m.reduce((s, p) => s + p[0], 0) / m.length, m.reduce((s, p) => s + p[1], 0) / m.length, m.reduce((s, p) => s + p[2], 0) / m.length];
    });
  }
  return cents
    .map((c, i) => ({ c, n: assign.filter((a) => a === i).length, members: assign.map((a, j) => (a === i ? j : -1)).filter((j) => j >= 0) }))
    .sort((a, b) => b.n - a.n);
}

// ---------------------------------------------------------------------------------------------
// face frame: u across the face (0 = middle, +-0.5 = face edges), v down (0 = top of forehead, 1 = chin)

const LM = {
  top: 10, chin: 152, left: 234, right: 454, noseTip: 1, noseBottom: 2, upperLip: 0, lowerLip: 17,
  mouthL: 61, mouthR: 291, lipTop: 13, lipBottom: 14,
  eyeLOut: 33, eyeLIn: 133, eyeLTop: 159, eyeLBot: 145, eyeROut: 263, eyeRIn: 362, eyeRTop: 386, eyeRBot: 374,
  browL: 105, browR: 334, bridge: 168, cheekL: 205, cheekR: 425, foreheadMid: 151,
};

interface Frame {
  ox: number; oy: number; // forehead top in px
  ux: number; uy: number; // unit vector across (px per face width)
  vx: number; vy: number; // unit vector down (px per face height)
  fw: number; fh: number;
  cx: number; // face middle along u at origin
}

function makeFrame(pts: number[][], w: number, h: number): Frame {
  const P = (i: number) => [pts[i][0] * w, pts[i][1] * h];
  const [lx, ly] = P(LM.left), [rx, ry] = P(LM.right), [tx, ty] = P(LM.top), [cx, cy] = P(LM.chin);
  const fw = Math.hypot(rx - lx, ry - ly), fh = Math.hypot(cx - tx, cy - ty);
  const ux = (rx - lx) / fw, uy = (ry - ly) / fw;
  // down is perpendicular to the eye line, pointing towards the chin
  let vx = -uy, vy = ux;
  if ((cx - tx) * vx + (cy - ty) * vy < 0) { vx = -vx; vy = -vy; }
  return { ox: tx, oy: ty, ux, uy, vx, vy, fw, fh, cx: ((lx + rx) / 2 - tx) * ux + ((ly + ry) / 2 - ty) * uy };
}
const toUV = (f: Frame, x: number, y: number): [number, number] => {
  const dx = x - f.ox, dy = y - f.oy;
  return [(dx * f.ux + dy * f.uy - f.cx) / f.fw, (dx * f.vx + dy * f.vy) / f.fh];
};
const toXY = (f: Frame, u: number, v: number): [number, number] => {
  const a = u * f.fw + f.cx, b = v * f.fh;
  return [f.ox + a * f.ux + b * f.vx, f.oy + a * f.uy + b * f.vy];
};

// ---------------------------------------------------------------------------------------------

export function analyzePhoto(input: PhotoInput): PhotoResult {
  const { w, h, rgba, mask } = input;
  const debug: Record<string, number | string> = {};
  const readings: Reading[] = [];
  const match: Partial<FigureSpec> = {};
  const say = (what: string, value: string, sure: number) => readings.push({ what, value, sure: Math.max(0, Math.min(1, sure)) });

  if (!input.faces.length) {
    return { ok: false, problem: "We couldn't find a face in this photo. Try one where the face is clear, facing the camera and not too small.", match, readings, debug };
  }
  // the biggest face is the person to make
  const face = [...input.faces].sort((a, b) => spread(b.points) - spread(a.points))[0];
  const pts = face.points;
  const F = makeFrame(pts, w, h);
  debug.faceWidthPx = Math.round(F.fw);
  const P = (i: number): [number, number] => [pts[i][0] * w, pts[i][1] * h];
  const UV = (i: number) => toUV(F, ...P(i));

  const px = (x: number, y: number) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= w || yi >= h) return -1;
    return yi * w + xi;
  };
  const rgbAt = (i: number): RGB => [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
  const lum = (i: number) => 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];

  /** Walks a box in face units and calls back for each pixel inside the image. */
  const scan = (u0: number, u1: number, v0: number, v1: number, cb: (i: number, u: number, v: number) => void) => {
    const corners = [toXY(F, u0, v0), toXY(F, u1, v0), toXY(F, u0, v1), toXY(F, u1, v1)];
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(w - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(h - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const [u, v] = toUV(F, x, y);
      if (u < u0 || u > u1 || v < v0 || v > v1) continue;
      cb(y * w + x, u, v);
    }
  };
  /** Share of pixels of a class in a box (and how many pixels the box had inside the image). */
  const share = (cls: number | number[], u0: number, u1: number, v0: number, v1: number) => {
    const set = Array.isArray(cls) ? cls : [cls];
    let n = 0, k = 0;
    scan(u0, u1, v0, v1, (i) => { n++; if (set.includes(mask[i])) k++; });
    return { s: n ? k / n : 0, n };
  };

  // ---- skin tone: cheeks and forehead, face-skin pixels only -----------------------------------
  const skinLabs: Lab[] = [];
  const patch = (cxp: number, cyp: number, r: number) => {
    for (let y = Math.floor(cyp - r); y <= cyp + r; y++) for (let x = Math.floor(cxp - r); x <= cxp + r; x++) {
      const i = px(x, y);
      if (i >= 0 && mask[i] === CLS.faceSkin) skinLabs.push(toLab(rgbAt(i)));
    }
  };
  const r = Math.max(2, F.fw * 0.07);
  patch(...P(LM.cheekL), r);
  patch(...P(LM.cheekR), r);
  patch(...P(LM.foreheadMid), r * 0.8);
  // light on one side of the face: use the brighter half of the samples (shadows read as darker skin)
  const small = F.fw < 60; // too few pixels for fine details (glasses, stubble)
  const covered = share(CLS.faceSkin, -0.3, 0.3, 0.35, 0.9).s < 0.35; // a mask, scarf or hand over the lower face
  debug.small = String(small);
  debug.covered = String(covered);
  const skin = skinLabs.length > 12 ? robustLab(skinLabs, 0.35, 0.92) : null;
  let cheekL = 60;
  if (skin && !(small && covered)) {
    cheekL = skin[0];
    const m = nearestAnchor(skin, SKIN_ANCHORS, 0.9);
    match.skin = m.name as FigureSpec["skin"];
    debug.skinLab = skin.map((x) => x.toFixed(0)).join(",");
    say("Skin tone", m.name, (1 - m.d / 30) * (small ? 0.6 : 1) * (skin[0] < 55 ? 0.7 : 1));
  }

  // ---- hair ---------------------------------------------------------------------------------------
  // hair pixels near this face (a box from well above the head to below the shoulders)
  const hairPts: { u: number; v: number; i: number }[] = [];
  scan(-1.3, 1.3, -1.1, 2.4, (i, u, v) => { if (mask[i] === CLS.hair) hairPts.push({ u, v, i }); });
  const otherTop = share(CLS.other, -0.45, 0.45, -0.45, 0.05).s;
  const hairTopShare = share(CLS.hair, -0.4, 0.4, -0.25, 0.08).s;
  const skinTopShare = share(CLS.faceSkin, -0.3, 0.3, -0.12, 0.05).s;
  debug.hairPixels = hairPts.length;
  debug.otherTop = otherTop.toFixed(2);
  debug.hairTop = hairTopShare.toFixed(2);

  // hat: accessories (or a band of one solid non-hair colour) covering the top of the head
  const hat = otherTop > 0.35 && otherTop > hairTopShare;
  if (hat) {
    const labs: Lab[] = [];
    scan(-0.45, 0.45, -0.45, 0.05, (i) => { if (mask[i] === CLS.other) labs.push(toLab(rgbAt(i))); });
    const hc = robustLab(labs);
    let brim = 0;
    // a cap's peak or a hat's brim sticks out past the head sides just above the forehead
    const side = share(CLS.other, 0.55, 0.85, -0.2, 0.08).s + share(CLS.other, -0.85, -0.55, -0.2, 0.08).s;
    brim = side / 2;
    let tall = 0;
    scan(-0.3, 0.3, -1.0, -0.45, (i) => { if (mask[i] === CLS.other) tall++; });
    tall /= Math.max(1, F.fw * F.fh * 0.6 * 0.55);
    const style = brim > 0.35 ? (tall > 0.35 ? "fedora" : "wide brim hat") : tall > 0.5 ? "top hat" : chroma(hc ?? [0, 0, 0]) < 12 && hc && hc[0] < 40 ? "beanie" : "cap";
    match.hair = style as FigureSpec["hair"];
    if (hc) match.hairColor = nearestCatalog(liftCloth(hc), CLOTH_POOL).name as FigureSpec["hairColor"];
    say("Hat", `${match.hairColor ?? ""} ${style}`.trim(), 0.55);
    debug.hat = `${style} brim ${brim.toFixed(2)} tall ${tall.toFixed(2)}`;
  }

  let hairLength: "none" | "ear" | "chin" | "shoulder" | "long" = "none";
  if (!hat) {
    const n = hairPts.length;
    const area = F.fw * F.fh; // pixels in one face box
    const rel = n / area;
    debug.hairArea = rel.toFixed(2);
    // hair colour: the middle of the hair (no edge pixels, no highlights)
    const core = hairPts.filter((p) => Math.abs(p.u) < 0.75 && p.v < 1.2);
    const hairLab = robustLab((core.length > 40 ? core : hairPts).map((p) => toLab(rgbAt(p.i))), 0.08, 0.6);
    if (hairLab) {
      // grey and white hair often looks warm under indoor light, so allow some colour
      const grayish = (chroma(hairLab) < 17 && hairLab[0] > 48) || (chroma(hairLab) < 8 && hairLab[0] > 38);
      const m = grayish ? nearestAnchor(hairLab, HAIR_ANCHORS.filter(([c]) => ["light gray", "dark gray", "white"].includes(c)), 0.9) : nearestAnchor(hairLab, HAIR_ANCHORS, 0.9);
      // vivid dyed hair: use the plastic colour itself
      const vivid = chroma(hairLab) > 38 && !(hueDeg(hairLab) > 20 && hueDeg(hairLab) < 75);
      match.hairColor = (vivid ? nearestCatalog(hairLab, ["red", "bright pink", "medium azure", "blue", "dark purple", "lime", "green", "orange"]).name : m.name) as FigureSpec["hairColor"];
      debug.hairLab = hairLab.map((x) => x.toFixed(0)).join(",");
    }

    // bald: no hair over the top of the head, skin showing there
    const topAbove = hairPts.filter((p) => p.v < 0.05 && Math.abs(p.u) < 0.45).length / (area * 0.9 * 0.25);
    debug.topAbove = topAbove.toFixed(2);
    if (n < area * 0.05 || (topAbove < 0.12 && skinTopShare > 0.4)) {
      match.hair = topAbove < 0.04 && n < area * 0.02 ? "bald" : "buzz cut";
      say("Hair", match.hair === "bald" ? "bald" : "very short (buzz cut)", 0.7);
    } else {
      // how high, how wide, how long
      const above = hairPts.filter((p) => p.v < 0.1 && Math.abs(p.u) < 0.6).map((p) => p.v).sort((a, b) => a - b);
      const topH = above.length ? -above[Math.floor(above.length * 0.02)] : 0; // height above forehead top, in face heights
      const wideRow = hairPts.filter((p) => p.v > -0.2 && p.v < 0.55).map((p) => Math.abs(p.u)).sort((a, b) => a - b);
      const halfW = wideRow.length ? wideRow[Math.floor(wideRow.length * 0.98)] : 0.5;
      // side curtains: hair beside the face/neck, away from the middle (a beard is in the middle)
      const sidesAt = (v0: number, v1: number) => {
        const l = share(CLS.hair, -0.95, -0.38, v0, v1), rr = share(CLS.hair, 0.38, 0.95, v0, v1);
        return { l: l.s, r: rr.s, both: Math.min(l.s, rr.s), any: Math.max(l.s, rr.s) };
      };
      const temple = sidesAt(0.25, 0.55), jaw = sidesAt(0.7, 0.95), neck = sidesAt(1.0, 1.25), shoulder = sidesAt(1.3, 1.6), chest = sidesAt(1.7, 2.2);
      debug.sides = [temple, jaw, neck, shoulder, chest].map((s) => `${s.l.toFixed(2)}/${s.r.toFixed(2)}`).join(" ");
      const has = (s: { l: number; r: number; any: number; both: number }, t: number) => s.both > t || s.any > t * 2.2;
      hairLength = has(chest, 0.12) ? "long" : has(shoulder, 0.12) ? "shoulder" : has(neck, 0.13) ? "chin" : has(jaw, 0.15) ? "chin" : "ear";
      // the photo stops before the shoulders but the hair carries on to its bottom edge: long hair
      const [, chinY] = toXY(F, 0, 1);
      if ((hairLength === "chin" || hairLength === "shoulder") && h - chinY < F.fh * 0.6 && Math.max(neck.l, neck.r) > 0.3) {
        let atEdge = 0;
        for (let x = 0; x < w; x++) if (mask[(h - 2) * w + x] === CLS.hair) atEdge++;
        if (atEdge > F.fw * 0.15) hairLength = "long";
        debug.hairAtEdge = atEdge;
      }
      // hairline across the forehead: for each column, how far down the hair comes
      const line = hairline(hairPts);
      debug.hairline = line.map((x) => (x === null ? "-" : x.toFixed(2))).join(" ");
      const known = line.filter((x): x is number => x !== null);
      const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : -0.2;
      const at = (j: number) => line[j] ?? mean;
      const n2 = line.length;
      const lft = (at(0) + at(1) + at(2)) / 3, rgt = (at(n2 - 1) + at(n2 - 2) + at(n2 - 3)) / 3, mid = (at(Math.floor(n2 / 2) - 1) + at(Math.floor(n2 / 2)) + at(Math.floor(n2 / 2) + 1)) / 3;
      const bangs = mean > 0.1; // hair hangs over the forehead
      const centrePart = !bangs && (lft + rgt) / 2 - mid > 0.045 && Math.abs(lft - rgt) < 0.08;
      const sidePart = Math.abs(lft - rgt) > 0.09;
      const leftHeavy = lft > rgt; // more hair hanging on the photo's left
      debug.fringe = `mean ${mean.toFixed(2)} L${lft.toFixed(2)} M${mid.toFixed(2)} R${rgt.toFixed(2)}`;
      // texture: how ragged the hair outline is, and how busy the hair is inside
      const rough = outlineRoughness(hairPts);
      const busy = textureBusy(hairPts, w, rgba, mask);
      debug.topH = topH.toFixed(2);
      debug.halfW = halfW.toFixed(2);
      debug.rough = rough.toFixed(2);
      debug.busy = busy.toFixed(1);
      const curly = (rough > 0.24 && busy > 12) || busy > 22;
      const wavy = !curly && (rough > 0.17 || busy > 15);
      const voluminous = halfW > 0.72 && topH > 0.3;
      // a bun or a top knot: a narrow mass of hair well above the head
      const topBlob = hairPts.filter((p) => p.v < -Math.max(0.3, topH * 0.75) && Math.abs(p.u) < 0.5);
      const blobW = topBlob.length ? topBlob.map((p) => Math.abs(p.u)).sort((a, b) => a - b)[Math.floor(topBlob.length * 0.95)] : 0;
      debug.blob = `${topBlob.length} w ${blobW.toFixed(2)}`;
      let style: string;
      if (curly && (halfW > 0.78 || (topH > 0.45 && halfW > 0.68))) style = "afro";
      else if (topBlob.length > area * 0.02 && blobW < 0.3 && hairLength === "ear") style = topH > 0.5 ? "high bun" : "bun";
      else if (hairLength === "long") style = curly ? (halfW > 0.7 ? "very curly" : "long curls") : wavy ? "long wavy" : centrePart ? "long centre part" : sidePart ? "long side part" : bangs ? "long straight" : "long tousled";
      else if (hairLength === "shoulder") style = curly ? "very curly" : wavy ? "layered" : centrePart ? "mid tousled" : bangs ? "shoulder length" : sidePart ? "layered" : "shoulder length";
      else if (hairLength === "chin") style = curly ? "curled ends" : halfW > 0.72 ? "wide bob" : centrePart ? "mid tousled" : sidePart ? "curled ends" : "bob";
      else if (curly) style = topH + mean > 0.24 ? "coils" : "short"; // thin curly hair sits close to the head
      else if (temple.any < 0.06 && rough < 0.12 && topH > 0.45 && n > area * 0.45) style = "pulled back";
      else if (voluminous) style = temple.any > 0.2 ? "curled ends" : wavy ? "short wavy" : "short tousled";
      else if (rough > 0.3 && topH > 0.25) style = "spiky";
      else if (bangs) style = mean > 0.2 ? "bowl cut" : sidePart ? (leftHeavy ? "side part" : "tousled side part") : rough > 0.2 ? "short tousled" : "short";
      else if (sidePart) style = wavy ? "short wavy" : leftHeavy ? "combed sideways" : "side part";
      else if (wavy) style = "swept back";
      else style = topH < 0.22 ? "slicked back" : "short";
      match.hair = style as FigureSpec["hair"];
      const lengthWord = { none: "", ear: "short", chin: "chin length", shoulder: "shoulder length", long: "long" }[hairLength];
      const tex = curly ? "curly" : wavy ? "wavy" : "straight";
      say("Hair", `${lengthWord}, ${tex}: ${style}`, 0.55 + Math.min(0.3, n / area / 4));
    }
    if (match.hairColor) say("Hair colour", match.hairColor, 0.65);
  }

  // ---- facial hair --------------------------------------------------------------------------------
  if (small || covered) {
    match.facialHair = "none";
    match.beard = false;
  } else {
    const [mlU] = UV(LM.mouthL), [mrU] = UV(LM.mouthR);
    const [, noseV] = UV(LM.noseBottom), [, upV] = UV(LM.upperLip), [, loV] = UV(LM.lowerLip), [, chinV] = UV(LM.chin);
    const half = Math.max(0.12, (mrU - mlU) / 2);
    const mous = share(CLS.hair, -half, half, noseV + 0.01, upV - 0.005).s;
    const chin = share(CLS.hair, -0.18, 0.18, loV + 0.02, chinV + 0.02).s;
    const jawL = share(CLS.hair, -0.42, -0.24, 0.62, 0.95).s, jawR = share(CLS.hair, 0.24, 0.42, 0.62, 0.95).s;
    const below = share(CLS.hair, -0.22, 0.22, chinV + 0.04, chinV + 0.3).s;
    // stubble or a beard the mask calls skin: the lower face is darker and duller than the cheeks
    const lowLabs: Lab[] = [];
    scan(-0.2, 0.2, loV + 0.03, chinV - 0.02, (i) => { if (mask[i] === CLS.faceSkin || mask[i] === CLS.hair) lowLabs.push(toLab(rgbAt(i))); });
    const upLabs: Lab[] = [];
    scan(-half, half, noseV + 0.02, upV - 0.01, (i) => { if (mask[i] === CLS.faceSkin || mask[i] === CLS.hair) upLabs.push(toLab(rgbAt(i))); });
    const low = robustLab(lowLabs, 0.2, 0.8), up = robustLab(upLabs, 0.2, 0.8);
    const darkChin = low && skin ? skin[0] - low[0] : 0;
    const darkLip = up && skin ? skin[0] - up[0] : 0;
    const dullChin = low && skin ? chroma(skin) - chroma(low) : 0;
    debug.facialHair = `mo ${mous.toFixed(2)} chin ${chin.toFixed(2)} jaw ${jawL.toFixed(2)}/${jawR.toFixed(2)} below ${below.toFixed(2)} dark ${darkChin.toFixed(0)}/${darkLip.toFixed(0)} dull ${dullChin.toFixed(0)}`;
    const jaw = Math.min(jawL, jawR);
    let fh: (typeof import("../figure").FACIAL_HAIR)[number] = "none";
    if (below > 0.35 && chin > 0.4) fh = "long beard";
    else if (chin > 0.35 && jaw > 0.25 && mous > 0.25) fh = "full beard";
    else if (chin > 0.35 && jaw > 0.18) fh = "short beard";
    else if (chin > 0.3 && mous > 0.2) fh = "goatee";
    else if (mous > 0.35 && chin < 0.2) fh = "moustache";
    else if ((darkChin > 22 && darkLip > 15) || chin > 0.15) fh = "stubble";
    match.facialHair = fh;
    match.beard = fh !== "none" && fh !== "stubble";
    if (fh !== "none") say("Facial hair", fh, fh === "stubble" ? 0.45 : 0.6);
  }

  // ---- glasses --------------------------------------------------------------------------------------
  if (small) {
    match.glassesStyle = "none";
    match.glasses = false;
  } else {
    const eyeBox = (o: number, i: number, t: number, b: number) => {
      const [ou, ov] = UV(o), [iu] = UV(i), [, tv] = UV(t), [, bv] = UV(b);
      const u0 = Math.min(ou, iu), u1 = Math.max(ou, iu), pad = (u1 - u0) * 0.35;
      return { u0: u0 - pad, u1: u1 + pad, v0: Math.min(tv, ov) - 0.05, v1: Math.max(bv, ov) + 0.06 };
    };
    const L = eyeBox(LM.eyeLOut, LM.eyeLIn, LM.eyeLTop, LM.eyeLBot), R = eyeBox(LM.eyeROut, LM.eyeRIn, LM.eyeRTop, LM.eyeRBot);
    const acc = (share(CLS.other, L.u0, L.u1, L.v0, L.v1).s + share(CLS.other, R.u0, R.u1, R.v0, R.v1).s) / 2;
    // a frame across the nose bridge: a thin dark band between the eyes
    const [, bridgeV] = UV(LM.bridge);
    let dark = 0, n = 0;
    scan(-0.05, 0.05, bridgeV - 0.06, bridgeV + 0.02, (i) => { n++; if (lum(i) < cheekL * 1.0 * 0.62 + 8) dark++; });
    const bridgeDark = n ? dark / n : 0;
    // dark lenses: very dark eye boxes
    let eyeDark = 0, en = 0;
    for (const B of [L, R]) scan(B.u0, B.u1, B.v0, B.v1, (i) => { en++; if (lum(i) < 45) eyeDark++; });
    const lenses = en ? eyeDark / en : 0;
    debug.glasses = `acc ${acc.toFixed(2)} bridge ${bridgeDark.toFixed(2)} dark ${lenses.toFixed(2)}`;
    let g: (typeof import("../figure").GLASSES)[number] = "none";
    if (lenses > 0.55 && (acc > 0.2 || bridgeDark > 0.3)) g = "sunglasses";
    else if (acc > 0.18 || (acc > 0.08 && bridgeDark > 0.35)) g = "rectangle";
    match.glassesStyle = g;
    match.glasses = g !== "none";
    if (g !== "none") say("Glasses", g === "sunglasses" ? "sunglasses" : "glasses", 0.55);
  }

  // ---- expression ---------------------------------------------------------------------------------
  {
    const b = face.blend;
    const smile = ((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2;
    const jawOpen = b.jawOpen ?? 0;
    const blinkL = b.eyeBlinkLeft ?? 0, blinkR = b.eyeBlinkRight ?? 0;
    const browDown = ((b.browDownLeft ?? 0) + (b.browDownRight ?? 0)) / 2;
    const browUp = b.browInnerUp ?? 0;
    // teeth showing: the gap between the lips is bright
    const [, t13] = UV(LM.lipTop), [, t14] = UV(LM.lipBottom);
    const [mlU] = UV(LM.mouthL), [mrU] = UV(LM.mouthR);
    let teeth = 0, tn = 0;
    if (t14 - t13 > 0.015) scan(mlU * 0.6, mrU * 0.6, t13, t14, (i) => { tn++; if (lum(i) > cheekL * 1.9 + 40 || lum(i) > 160) teeth++; });
    const teethShare = tn ? teeth / tn : 0;
    debug.expression = `smile ${smile.toFixed(2)} jaw ${jawOpen.toFixed(2)} blink ${blinkL.toFixed(2)}/${blinkR.toFixed(2)} browDown ${browDown.toFixed(2)} up ${browUp.toFixed(2)} teeth ${teethShare.toFixed(2)}`;
    let fc: FigureSpec["face"] = "calm";
    if (Math.abs(blinkL - blinkR) > 0.45 && Math.max(blinkL, blinkR) > 0.6) fc = "wink";
    else if (jawOpen > 0.45 && smile < 0.3) fc = "surprised";
    else if (smile > 0.6 && jawOpen > 0.35) fc = "laugh";
    else if (smile > 0.45 && (teethShare > 0.2 || jawOpen > 0.12)) fc = "grin";
    else if (Math.abs((b.mouthSmileLeft ?? 0) - (b.mouthSmileRight ?? 0)) > 0.25 && Math.max(b.mouthSmileLeft ?? 0, b.mouthSmileRight ?? 0) > 0.3) fc = "smirk";
    else if (smile > 0.25) fc = "smile";
    else if (browDown > 0.75 && smile < 0.1) fc = "determined";
    match.face = fc;
    say("Expression", fc === "grin" ? "big smile" : fc, 0.7);
  }

  // ---- clothes -------------------------------------------------------------------------------------
  {
    const [, chinV] = UV(LM.chin);
    // torso band: from just under the chin to about the waist (2.6 face heights down)
    const torsoTop = chinV + 0.25, torsoBot = chinV + 2.5;
    const tops: { lab: Lab; u: number; v: number; i: number }[] = [];
    scan(-1.6, 1.6, torsoTop, torsoBot, (i, u, v) => { if (mask[i] === CLS.clothes) tops.push({ lab: toLab(rgbAt(i)), u, v, i }); });
    const skinBody: { u: number; v: number }[] = [];
    scan(-1.8, 1.8, chinV + 0.1, chinV + 2.2, (i, u, v) => { if (mask[i] === CLS.bodySkin) skinBody.push({ u, v }); });
    debug.topPixels = tops.length;
    if (tops.length > F.fw * F.fh * 0.15) {
      const cl = kmeans(tops.map((t) => t.lab), 3);
      // the jacket or the top: the biggest colour, judged away from the middle strip
      const sideLabs = tops.filter((t) => Math.abs(t.u) > 0.38).map((t) => t.lab);
      const sideC = kmeans(sideLabs.length > 200 ? sideLabs : tops.map((t) => t.lab), 2)[0]?.c ?? cl[0].c;
      const torso = nearestCatalog(liftCloth(sideC), CLOTH_POOL);
      match.torso = torso.name as FigureSpec["torso"];
      let print: FigureSpec["print"] = "plain";
      let printColor: string | null = null;
      // open jacket or suit: below the chin, clothes of another colour than the jacket (a shirt, a tie)
      const inner = tops.filter((t) => t.v > chinV + 0.05 && t.v < chinV + 1.3 && Math.abs(t.u) < 0.45 && dist(t.lab, sideC, 0.8) > 22);
      const box = tops.filter((t) => t.v > chinV + 0.05 && t.v < chinV + 0.7 && Math.abs(t.u) < 0.3).length;
      const innerTop = inner.filter((t) => t.v < chinV + 0.7 && Math.abs(t.u) < 0.3).length;
      const innerShare = box ? innerTop / box : 0;
      debug.clothes = `side ${sideC.map((x) => x.toFixed(0))} inner ${innerShare.toFixed(2)} k ${cl.map((c) => c.n).join("/")}`;
      let tie: string | null = null;
      const darkInner = (() => { const d = robustLab(inner.map((t) => t.lab)); return !!d && d[0] < 20 && sideC[0] > 40; })();
      if (innerShare > 0.18 && inner.length > F.fw * F.fh * 0.04 && !darkInner) {
        const ic = kmeans(inner.map((t) => t.lab), 2);
        let shirt = ic[0], tieC = ic[1];
        // the tie is the narrower colour (its pixels hug the middle)
        if (tieC) {
          const spreadOf = (members: number[]) => {
            const us = members.map((j) => inner[j * Math.max(1, Math.floor(inner.length / 4000))]?.u ?? 0).sort((a, b) => a - b);
            return us.length ? us[Math.floor(us.length * 0.9)] - us[Math.floor(us.length * 0.1)] : 1;
          };
          const s0 = spreadOf(shirt.members), s1 = spreadOf(tieC.members);
          if (s0 < s1 && tieC.n > shirt.n * 0.45) [shirt, tieC] = [tieC, shirt];
          debug.tie = `${shirt.c.map((x) => x.toFixed(0))} (${s0.toFixed(2)}) vs ${tieC.c.map((x) => x.toFixed(0))} (${s1.toFixed(2)}) n ${shirt.n}/${tieC.n}`;
          if (tieC.n > shirt.n * 0.25 && dist(tieC.c, shirt.c, 0.8) > 25) tie = nearestCatalog(liftCloth(tieC.c), CLOTH_POOL).name;
        }
        // a light, nearly grey shirt is a white shirt in warm or dim light
        printColor = shirt.c[0] > 52 && chroma(shirt.c) < 20 ? "white" : nearestCatalog(liftCloth(shirt.c), CLOTH_POOL).name;
        const shirtLike = (["white", "light gray", "light nougat", "medium azure", "medium blue", "tan", "bright pink", "medium lavender", "yellow"] as string[]).includes(printColor);
        print = tie ? (torso.name === printColor ? "shirt and tie" : "suit and tie") : shirtLike ? "suit" : "open jacket";
      }
      // V-neck or low neckline: skin shows down the middle of the chest
      const neckSkin = skinBody.filter((s) => Math.abs(s.u) < 0.12 && s.v > chinV + 0.45 && s.v < chinV + 0.9).length;
      const neckBox = 0.24 * 0.45 * F.fw * F.fh;
      debug.neckSkin = (neckSkin / neckBox).toFixed(2);
      if (print === "plain" && neckSkin / neckBox > 0.3) print = "v-neck";
      // short sleeves: bare upper arms beside the body
      const armL = skinBody.filter((s) => s.u < -0.85 && s.v > chinV + 0.3 && s.v < chinV + 1.1).length;
      const armR = skinBody.filter((s) => s.u > 0.85 && s.v > chinV + 0.3 && s.v < chinV + 1.1).length;
      const armSkin = Math.min(armL, armR);
      const sleeves = armSkin > F.fw * F.fh * 0.05;
      debug.armSkin = armSkin;
      if (sleeves) {
        match.arms = match.skin ?? "light nougat";
        if (print === "plain") print = "t-shirt";
      } else match.arms = null;
      // stripes: lightness rows that repeat down the body
      if (print === "plain" || print === "t-shirt") {
        const stripe = stripeStrength(tops, chinV);
        debug.stripes = stripe.score.toFixed(2);
        if (stripe.score > 0.3 && cl[1] && cl[1].n > cl[0].n * 0.25) {
          print = "stripes";
          printColor = nearestCatalog(liftCloth(cl[1].c), CLOTH_POOL).name;
        }
      }
      // hood: clothes rising beside the face to ear height
      const hoodL = share(CLS.clothes, -0.85, -0.5, 0.5, 0.95).s, hoodR = share(CLS.clothes, 0.5, 0.85, 0.5, 0.95).s;
      debug.hood = `${hoodL.toFixed(2)}/${hoodR.toFixed(2)}`;
      if (print === "plain" && Math.min(hoodL, hoodR) > 0.3) print = "hoodie";
      if (print === "plain" && cl[1] && cl[1].n > cl[0].n * 0.35 && dist(cl[0].c, cl[1].c, 0.9) > 25) {
        // a big second colour on a plain top: a printed design, keep it as a sweater pattern colour
        printColor = nearestCatalog(liftCloth(cl[1].c), CLOTH_POOL).name;
      }
      match.print = print;
      match.printColor = (printColor ?? (["white", "light gray", "yellow", "light nougat", "tan", "lime", "bright pink", "medium azure"].includes(torso.name) ? "dark blue" : "white")) as FigureSpec["printColor"];
      match.tie = tie as FigureSpec["tie"];
      const what = print === "plain" ? "plain top" : print;
      say("Top", `${torso.name} ${what}${printColor && print !== "plain" ? ` with ${printColor}` : ""}${tie ? `, ${tie} tie` : ""}`, 0.75 - torso.d / 80);
      if (sleeves) say("Sleeves", "short (arms show skin)", 0.55);

      // legs: clothes well below the waist, if the photo goes that far down
      const legs: Lab[] = [];
      scan(-0.9, 0.9, chinV + 3.7, chinV + 6.5, (i) => { if (mask[i] === CLS.clothes) legs.push(toLab(rgbAt(i))); });
      debug.legPixels = legs.length;
      if (legs.length > F.fw * F.fh * 0.25) {
        const lc = kmeans(legs, 2)[0].c;
        match.legs = nearestCatalog(liftCloth(lc), CLOTH_POOL).name as FigureSpec["legs"];
        say("Legs", match.legs, 0.6);
      } else {
        // not in the photo: suits get matching trousers, everything else jeans
        match.legs = (print.startsWith("suit") ? match.torso : "dark blue") as FigureSpec["legs"];
        say("Legs", `${match.legs} (not in the photo, our guess)`, 0.25);
      }
    } else {
      say("Top", "not in the photo, so we kept your current top", 0.2);
    }
  }

  return { ok: true, match, readings, debug };
}

/** For columns across the forehead (u -0.36..0.36), the lowest hair above the eyes, or null. */
function hairline(pts: { u: number; v: number }[]): (number | null)[] {
  const cols = 9, out: (number | null)[] = new Array(cols).fill(null);
  const cnt = new Array(cols).fill(0);
  for (const p of pts) {
    if (Math.abs(p.u) >= 0.36 || p.v > 0.32 || p.v < -0.6) continue;
    const j = Math.min(cols - 1, Math.floor(((p.u + 0.36) / 0.72) * cols));
    cnt[j]++;
    if (out[j] === null || p.v > out[j]!) out[j] = p.v;
  }
  return out.map((x, j) => (cnt[j] > 3 ? x : null));
}

function spread(points: number[][]) {
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
  for (const [x, y] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return (x1 - x0) * (y1 - y0);
}

/**
 * How ragged the hair outline is: for each angle around the head, the outer edge of the hair,
 * and how much that edge jumps between neighbouring angles (smooth hair changes slowly).
 */
function outlineRoughness(pts: { u: number; v: number }[]): number {
  const N = 72;
  const edge = new Array(N).fill(0);
  const cy = 0.45; // around the middle of the head
  for (const p of pts) {
    if (p.v > 1.0) continue;
    const a = Math.atan2(p.v - cy, p.u);
    if (a > -0.2 && a < Math.PI + 0.2) continue; // only the upper half (lower half is the face)
    const k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * N) % N;
    const rr = Math.hypot(p.u, p.v - cy);
    if (rr > edge[k]) edge[k] = rr;
  }
  const vals = edge.map((e, k) => ({ e, k })).filter((x) => x.e > 0);
  if (vals.length < 8) return 0;
  let jump = 0, cnt = 0;
  for (let j = 1; j < vals.length - 1; j++) {
    if (vals[j].k - vals[j - 1].k !== 1 || vals[j + 1].k - vals[j].k !== 1) continue;
    const smooth = (vals[j - 1].e + vals[j + 1].e) / 2;
    jump += Math.abs(vals[j].e - smooth) / Math.max(0.3, smooth);
    cnt++;
  }
  return cnt ? (jump / cnt) * 10 : 0;
}

/** Average local lightness change inside the hair (curls and coils are busy, straight hair is calm). */
function textureBusy(pts: { i: number }[], w: number, rgba: ArrayLike<number>, mask: ArrayLike<number>): number {
  let s = 0, n = 0;
  const L = (i: number) => 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  const step = Math.max(1, Math.floor(pts.length / 6000));
  for (let j = 0; j < pts.length; j += step) {
    const i = pts[j].i;
    const nb = [i + 2, i - 2, i + 2 * w, i - 2 * w];
    if (nb.some((k) => k < 0 || k >= mask.length || mask[k] !== 1)) continue;
    const c = L(i);
    s += nb.reduce((a, k) => a + Math.abs(L(k) - c), 0) / 4;
    n++;
  }
  // relative to how bright the hair is (dark hair has less contrast to show)
  return n ? s / n : 0;
}

/** Repeating light/dark rows down the middle of the top (striped tops). */
function stripeStrength(tops: { lab: Lab; u: number; v: number }[], chinV: number) {
  const rows = new Map<number, number[]>();
  const bin = 0.03;
  for (const t of tops) {
    if (Math.abs(t.u) > 0.5 || t.v > chinV + 2.2) continue;
    const k = Math.round(t.v / bin);
    (rows.get(k) ?? rows.set(k, []).get(k)!).push(t.lab[0]);
  }
  const keys = [...rows.keys()].sort((a, b) => a - b);
  const prof = keys.map((k) => rows.get(k)!.reduce((a, b) => a + b, 0) / rows.get(k)!.length);
  if (prof.length < 16) return { score: 0 };
  // remove slow light changes (shading, folds), keep only quick repeats
  const d = prof.map((p, i) => {
    const win = prof.slice(Math.max(0, i - 4), i + 5);
    return p - win.reduce((a, b) => a + b, 0) / win.length;
  });
  const v0 = d.reduce((a, b) => a + b * b, 0) / d.length;
  if (v0 < 25) return { score: 0 }; // too little light/dark change for stripes
  let best = 0;
  const ac = (lag: number) => {
    let c = 0;
    for (let i = lag; i < d.length; i++) c += d[i] * d[i - lag];
    return c / (d.length - lag) / v0;
  };
  // a stripe pattern is anti-correlated at half its period and correlated at the full period, twice
  for (let lag = 3; lag < Math.min(14, d.length / 3); lag++) {
    const half = Math.round(lag / 2);
    best = Math.max(best, Math.min(ac(lag), ac(lag * 2), -ac(half)));
  }
  return { score: best };
}
