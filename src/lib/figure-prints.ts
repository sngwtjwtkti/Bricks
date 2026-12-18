/**
 * The prints of a Wishbrick figure, drawn as SVG in each surface's own coordinates (LDraw units),
 * at the level of detail of a boxed figure: faces with brows, lashes, highlights, lips, cheek and
 * smile lines, freckles and stubble; tops with collars, seams, folds, pockets, zips, buttons and
 * ties, front and back; sleeves and cuffs on the arms; belts, pockets, creases, skirts and shoes on
 * the hips and legs. All the artwork is Wishbrick's own.
 *
 * The 3D view maps each area onto the real part (see figure-3d.ts); the same SVG goes to the print
 * shop. No DOM and no React here, so it runs in the browser and in Node alike.
 */
import { rgbOf } from "./engine/catalog";
import { facialHairOf, glassesOf, type FigureSpec } from "./figure";
import { hairPiece } from "./figure-parts";

export type PrintId = "face" | "torsoFront" | "torsoBack" | "lowerFront" | "lowerBack" | "lowerSide" | "arm";

/** Each print area in its surface's units, and the texture size it is drawn at. */
export const PRINT_AREAS: Record<PrintId, { x: number; y: number; w: number; h: number; px: number; py: number }> = {
  // the head all round: arc length (radius 13) from the front, top of the head (0) to the neck (24)
  face: { x: -13 * Math.PI, y: 0, w: 26 * Math.PI, h: 24, px: 2048, py: 512 },
  torsoFront: { x: -20, y: 0, w: 40, h: 32, px: 1024, py: 1024 },
  torsoBack: { x: -20, y: 0, w: 40, h: 32, px: 512, py: 512 },
  // hips and legs, from the top of the hips (y 30) to the soles (y 72)
  lowerFront: { x: -20, y: 30, w: 40, h: 42, px: 1024, py: 1024 },
  lowerBack: { x: -20, y: 30, w: 40, h: 42, px: 512, py: 512 },
  // the outside of the legs: forward is +x here (toe on the right)
  lowerSide: { x: -12, y: 30, w: 24, h: 42, px: 256, py: 512 },
  // round the arm (outside 0, front -9.4, back +9.4) and down it, from the shoulder top (0) to the wrist (~22)
  arm: { x: -19, y: -4, w: 38, h: 28, px: 256, py: 256 },
};

type RGB = [number, number, number];
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lum = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const BLACK: RGB = [24, 20, 18], WHITE: RGB = [250, 250, 246];
const c = (name: string) => rgbOf(name) as RGB;
/** A darker tone of a colour for lines and folds (lighter on very dark colours). */
const shade = (col: RGB, k = 0.38): RGB => (lum(col) < 0.12 ? mix(col, WHITE, 0.22) : mix(col, BLACK, k));
/** A lighter tone for highlights. */
const light = (col: RGB, k = 0.35): RGB => mix(col, WHITE, k);
/** Line colour on a surface: black on light colours, a dark tone of the colour on dark ones. */
const ink = (bg: RGB): RGB => (lum(bg) < 0.2 ? mix(bg, BLACK, 0.55) : BLACK);
const f = (n: number) => +n.toFixed(2);

function svg(id: PrintId, bg: string, body: string) {
  const a = PRINT_AREAS[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(a.x)} ${a.y} ${f(a.w)} ${a.h}" width="${a.px}" height="${a.py}" preserveAspectRatio="none"><rect x="${f(a.x - 1)}" y="${a.y - 1}" width="${f(a.w + 2)}" height="${a.h + 2}" fill="${bg}"/>${body}</svg>`;
}
const path = (d: string, fill: RGB | "none", stroke?: RGB, w = 0.35, extra = "") =>
  `<path d="${d}" fill="${fill === "none" ? "none" : hex(fill)}"${stroke ? ` stroke="${hex(stroke)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ""}${extra}/>`;
const circle = (x: number, y: number, r: number, fill: RGB, extra = "") => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${hex(fill)}"${extra}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, col: RGB, w = 0.3, extra = "") =>
  `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${hex(col)}" stroke-width="${w}" stroke-linecap="round"${extra}/>`;
/** Deterministic pseudo-random numbers, so a figure always prints the same. */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

/* ------------------------------------------------------------------ face */

const EYE_Y = 9.3, EYE_X = 4.1, MOUTH_Y = 13.3;

function eyes(spec: FigureSpec, col: RGB, skin: RGB): string {
  const out: string[] = [];
  const face = spec.face;
  const lash = !!spec.lashes;
  for (const side of [-1, 1]) {
    const x = side * EYE_X;
    const winkThis = face === "wink" && side === 1;
    const happyClosed = face === "laugh";
    if (winkThis || happyClosed) {
      // a closed, smiling eye
      out.push(path(`M${x - 1.5} ${EYE_Y + 0.5} Q${x} ${EYE_Y - 1.4} ${x + 1.5} ${EYE_Y + 0.5}`, "none", col, 0.62));
      if (lash) out.push(path(`M${x + side * 1.35} ${EYE_Y + 0.1} l${side * 0.75} -0.65`, "none", col, 0.4));
      continue;
    }
    const big = face === "surprised" ? 1.18 : 1;
    const rx = 1.12 * big, ry = (face === "shy" ? 1.25 : 1.5) * big;
    const lidCut = face === "determined" || face === "smirk" ? 0.55 : 0;
    out.push(`<ellipse cx="${f(x)}" cy="${f(EYE_Y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${hex(col)}"/>`);
    if (lidCut) {
      // a heavier upper lid: skin cut across the top of the eye, angled inward
      const inner = -side;
      out.push(path(`M${x - 2} ${EYE_Y - ry - 0.6} L${x + 2} ${EYE_Y - ry - 0.6} L${x + 2} ${EYE_Y - ry + lidCut + (inner > 0 ? 0.55 : 0)} L${x - 2} ${EYE_Y - ry + lidCut + (inner < 0 ? 0.55 : 0)} Z`, skin));
    }
    // two highlights: the big catch light up and to the left, a small one below it
    out.push(circle(x - 0.38, EYE_Y - 0.55 * big, 0.44 * big, WHITE));
    out.push(circle(x + 0.42, EYE_Y + 0.55 * big, 0.17 * big, WHITE, ` opacity="0.9"`));
    if (lash) {
      out.push(path(`M${x + side * (rx - 0.15)} ${EYE_Y - 0.6} q${side * 0.55} -0.25 ${side * 1.05} -1.05`, "none", col, 0.42));
      out.push(path(`M${x + side * (rx - 0.45)} ${EYE_Y - 1.15} q${side * 0.4} -0.35 ${side * 0.7} -1.0`, "none", col, 0.34));
    }
  }
  return out.join("");
}

function brows(spec: FigureSpec, col: RGB): string {
  const face = spec.face;
  // [inner y, outer y, arch] per expression
  const shape: Record<string, [number, number, number]> = {
    smile: [7.5, 7.3, 0.75], grin: [7.2, 7.1, 0.85], calm: [7.6, 7.6, 0.45], wink: [7.3, 7.0, 0.8], surprised: [5.7, 6.1, 1.0],
    determined: [8.4, 6.8, 0.15], smirk: [7.9, 6.9, 0.4], laugh: [6.9, 7.0, 0.9], shy: [6.9, 7.8, 0.4], cheeky: [7.0, 7.2, 0.9],
  };
  const [yi0, yo0, arch] = shape[face] ?? shape.smile;
  const yi = yi0 - 1.35, yo = yo0 - 1.35;
  const thick = spec.lashes ? 0.55 : 0.8;
  const out: string[] = [];
  for (const side of [-1, 1]) {
    const xi = side * 1.75, xo = side * 6.2;
    // smirk: one brow raised
    const lift = face === "smirk" && side === -1 ? -0.9 : face === "cheeky" && side === 1 ? -0.7 : 0;
    const mx = (xi + xo) / 2, my = (yi + yo) / 2 - arch + lift;
    // a tapered brow: thick at the inner end, thin at the outer
    out.push(path(`M${xi} ${yi + lift + thick / 2} Q${mx} ${my + thick * 0.6} ${xo} ${yo + lift + 0.1} Q${mx} ${my - thick * 0.55} ${xi} ${yi + lift - thick / 2} Z`, col, col, 0.12));
  }
  return out.join("");
}

function mouth(spec: FigureSpec, col: RGB, skin: RGB, lip: RGB | null): string {
  const y = MOUTH_Y;
  const inside: RGB = [92, 24, 26], tongue: RGB = [214, 92, 98];
  const out: string[] = [];
  const corner = (x: number, yy: number, dir: number) => path(`M${x} ${yy} q${dir * 0.55} -0.1 ${dir * 0.75} -0.75`, "none", col, 0.4);
  switch (spec.face) {
    case "grin":
    case "laugh":
    case "cheeky": {
      const w = spec.face === "laugh" ? 4.3 : 4.0, d = spec.face === "laugh" ? 3.6 : 3.0;
      const open = `M${-w} ${y - 0.4} Q0 ${y + 0.4} ${w} ${y - 0.4} Q${w * 0.72} ${y + d} 0 ${y + d} Q${-w * 0.72} ${y + d} ${-w} ${y - 0.4} Z`;
      out.push(path(open, inside));
      // top teeth, then the tongue
      out.push(`<clipPath id="m"><path d="${open}"/></clipPath>`);
      out.push(`<g clip-path="url(#m)">${path(`M${-w} ${y - 1} L${w} ${y - 1} L${w} ${y + 0.95} Q0 ${y + 1.55} ${-w} ${y + 0.95} Z`, WHITE)}${spec.face === "cheeky" ? path(`M-1.6 ${y + d + 0.2} Q-1.6 ${y + 1.6} 0.4 ${y + 1.7} Q2.2 ${y + 1.8} 2 ${y + d + 0.2} Z`, tongue) : `<ellipse cx="0" cy="${f(y + d - 0.2)}" rx="${f(w * 0.45)}" ry="${f(d * 0.32)}" fill="${hex(tongue)}"/>`}${line(-0.9, y - 0.6, -0.9, y + 1.0, mix(WHITE, BLACK, 0.18), 0.12)}${line(0.9, y - 0.6, 0.9, y + 1.0, mix(WHITE, BLACK, 0.18), 0.12)}</g>`);
      out.push(path(open, "none", col, 0.42));
      if (lip) out.push(path(`M${-w + 0.3} ${y + 0.15} Q0 ${y + d + 1.15} ${w - 0.3} ${y + 0.15} Q0 ${y + d + 0.45} ${-w + 0.3} ${y + 0.15} Z`, lip));
      out.push(corner(-w - 0.05, y - 0.35, -1), corner(w + 0.05, y - 0.35, 1));
      break;
    }
    case "surprised":
      out.push(`<ellipse cx="0" cy="${f(y + 0.6)}" rx="1.45" ry="1.85" fill="${hex(inside)}" stroke="${hex(col)}" stroke-width="0.4"/>`);
      out.push(`<ellipse cx="0" cy="${f(y + 1.5)}" rx="0.8" ry="0.7" fill="${hex(tongue)}"/>`);
      if (lip) out.push(`<ellipse cx="0" cy="${f(y + 0.6)}" rx="1.95" ry="2.35" fill="none" stroke="${hex(lip)}" stroke-width="0.55"/>`);
      break;
    case "determined":
      out.push(path(`M-3.2 ${y + 0.6} Q0 ${y - 0.1} 3.2 ${y + 0.4}`, "none", col, 0.55));
      out.push(path(`M2.9 ${y + 0.35} l0.75 0.55`, "none", col, 0.4));
      if (lip) out.push(path(`M-2.6 ${y + 0.85} Q0 ${y + 1.9} 2.6 ${y + 0.75} Q0 ${y + 1.3} -2.6 ${y + 0.85} Z`, lip));
      break;
    case "smirk":
      out.push(path(`M-3 ${y + 0.5} Q0.5 ${y + 1.2} 3.4 ${y - 0.8}`, "none", col, 0.55));
      out.push(corner(3.35, y - 0.75, 1));
      if (lip) out.push(path(`M-2.5 ${y + 0.85} Q0.5 ${y + 2.2} 2.9 ${y - 0.1} Q0.5 ${y + 1.5} -2.5 ${y + 0.85} Z`, lip));
      break;
    case "shy":
      out.push(path(`M-2 ${y + 0.2} Q0 ${y + 1.4} 2 ${y + 0.2}`, "none", col, 0.5));
      if (lip) out.push(path(`M-1.7 ${y + 0.6} Q0 ${y + 2} 1.7 ${y + 0.6} Q0 ${y + 1.4} -1.7 ${y + 0.6} Z`, lip));
      // blushing cheeks
      for (const s of [-1, 1]) out.push(`<ellipse cx="${s * 6.3}" cy="${f(y - 1.6)}" rx="1.6" ry="0.95" fill="#f08a8a" opacity="0.55"/>`);
      break;
    case "calm":
      out.push(path(`M-2.8 ${y + 0.1} Q0 ${y + 1.5} 2.8 ${y + 0.1}`, "none", col, 0.5));
      if (lip) out.push(path(`M-2.4 ${y + 0.5} Q0 ${y + 2.3} 2.4 ${y + 0.5} Q0 ${y + 1.5} -2.4 ${y + 0.5} Z`, lip));
      break;
    default: { // smile, wink
      const w = 3.6;
      out.push(path(`M${-w} ${y - 0.3} Q0 ${y + 2.9} ${w} ${y - 0.3}`, "none", col, 0.58));
      out.push(corner(-w - 0.05, y - 0.2, -1), corner(w + 0.05, y - 0.2, 1));
      if (lip) out.push(path(`M${-w + 0.6} ${y + 0.5} Q0 ${y + 3.6} ${w - 0.6} ${y + 0.5} Q0 ${y + 2.6} ${-w + 0.6} ${y + 0.5} Z`, lip));
      else out.push(path(`M-1.1 ${y + 2.25} Q0 ${y + 2.7} 1.1 ${y + 2.25}`, "none", shade(skin, 0.32), 0.3)); // lower lip shadow
    }
  }
  void skin;
  return out.join("");
}

function facialHair(spec: FigureSpec, hair: RGB, skin: RGB, rand: () => number): string {
  const kind = facialHairOf(spec);
  if (kind === "none" || kind === "long beard") return kind === "long beard" ? stubbleDots(hair, skin, rand, 0.5) : "";
  const out: string[] = [];
  const hc = lum(hair) > 0.55 ? mix(hair, BLACK, 0.15) : hair;
  const hl = light(hc, 0.25), hd = shade(hc, 0.3);
  if (kind === "stubble") return stubbleDots(hc, skin, rand, 1);
  const y = MOUTH_Y;
  if (kind === "moustache" || kind === "goatee" || kind === "short beard" || kind === "full beard") {
    // moustache over the lip
    out.push(path(`M-4.3 ${y - 0.2} Q-3.6 ${y - 2.4} -0.9 ${y - 2.2} Q0 ${y - 1.7} 0.9 ${y - 2.2} Q3.6 ${y - 2.4} 4.3 ${y - 0.2} Q2.6 ${y - 0.9} 0 ${y - 1.0} Q-2.6 ${y - 0.9} -4.3 ${y - 0.2} Z`, hc, hd, 0.25));
    for (let i = -3; i <= 3; i++) if (i) out.push(line(i * 1.1, y - 2.0, i * 1.25, y - 1.1, hl, 0.15));
  }
  if (kind === "goatee") {
    out.push(path(`M-2.2 ${y + 2.5} Q0 ${y + 2.0} 2.2 ${y + 2.5} Q1.9 ${y + 5.3} 0 ${y + 5.6} Q-1.9 ${y + 5.3} -2.2 ${y + 2.5} Z`, hc, hd, 0.2));
  }
  if (kind === "short beard" || kind === "full beard") {
    const deep = kind === "full beard" ? 1.4 : 0;
    // a beard following the jaw from ear to ear, leaving the mouth
    out.push(path(`M-10.4 ${7.6} L-10.2 ${13.5} Q-8.6 ${19.6 + deep} 0 ${21.2 + deep} Q8.6 ${19.6 + deep} 10.2 ${13.5} L10.4 7.6 L9.0 7.6 L8.4 ${12.6} Q6.5 ${y + 2.4} 3.6 ${y + 2.6} Q0 ${y + 3.6} -3.6 ${y + 2.6} Q-6.5 ${y + 2.4} -8.4 ${12.6} L-9 7.6 Z`, hc, hd, 0.25));
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI, rr = 8.6 + rand() * 1.4;
      const x = Math.cos(a) * rr, yy = 12.5 + Math.sin(a) * (7.5 + deep) * (0.6 + rand() * 0.4);
      if (Math.abs(x) < 3.8 && yy < y + 3.4) continue;
      out.push(line(x, yy, x + (rand() - 0.5) * 0.5, yy + 0.7, rand() > 0.5 ? hl : hd, 0.14));
    }
  }
  return out.join("");
}

function stubbleDots(hair: RGB, skin: RGB, rand: () => number, density: number): string {
  const col = mix(hair, skin, 0.2);
  // a faint shadow over the jaw, then fine dots
  const dots: string[] = [`<path d="M-10.6 8.8 L-10.3 13 Q-8.6 19.6 0 20.6 Q8.6 19.6 10.3 13 L10.6 8.8 L9.2 8.8 Q8.6 14.6 4.4 ${f(MOUTH_Y + 1.6)} Q0 ${f(MOUTH_Y + 2.6)} -4.4 ${f(MOUTH_Y + 1.6)} Q-8.6 14.6 -9.2 8.8 Z" fill="${hex(col)}" opacity="0.16"/>`];
  for (let i = 0; i < 520 * density; i++) {
    const a = rand() * Math.PI, rr = 4 + rand() * 6.2;
    const x = Math.cos(a) * rr * 1.05, y = 11.2 + Math.sin(a) * rr * 0.95;
    if (y > 21.5 || (Math.abs(x) < 3.9 && y < MOUTH_Y + 2.2 && y > MOUTH_Y - 2.4)) continue;
    dots.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.07 + rand() * 0.06)}"/>`);
  }
  return `<g fill="${hex(col)}" opacity="0.75">${dots.join("")}</g>`;
}

function glasses(spec: FigureSpec): string {
  const kind = glassesOf(spec);
  if (kind === "none") return "";
  const frame: RGB = kind === "round" ? [176, 141, 87] : [28, 28, 30];
  const out: string[] = [];
  const lens = kind === "sunglasses" ? `fill="#20242c" fill-opacity="0.92"` : `fill="#d9eef7" fill-opacity="0.28"`;
  for (const s of [-1, 1]) {
    const x = s * EYE_X;
    if (kind === "round") out.push(`<circle cx="${x}" cy="${EYE_Y}" r="2.45" ${lens} stroke="${hex(frame)}" stroke-width="0.5"/>`);
    else if (kind === "sunglasses") out.push(`<path d="M${x - 2.9} ${EYE_Y - 1.7} L${x + 2.9} ${EYE_Y - 1.7} Q${x + 2.9} ${EYE_Y + 2.4} ${x} ${EYE_Y + 2.4} Q${x - 2.9} ${EYE_Y + 2.4} ${x - 2.9} ${EYE_Y - 1.7} Z" ${lens} stroke="${hex(frame)}" stroke-width="0.5"/>`);
    else out.push(`<rect x="${x - 2.7}" y="${EYE_Y - 1.9}" width="5.4" height="3.9" rx="0.9" ${lens} stroke="${hex(frame)}" stroke-width="0.55"/>`);
    // arm back to the ear
    out.push(line(s * (EYE_X + 2.7), EYE_Y - 1.0, s * 11.6, EYE_Y - 0.6, frame, 0.45));
    if (kind === "sunglasses") out.push(path(`M${x - 2.1} ${EYE_Y - 0.9} l1.3 0 l-1.6 2`, "none", [120, 130, 150], 0.3, ` opacity="0.8"`));
    else out.push(line(x - 1.6, EYE_Y - 1.1, x - 0.7, EYE_Y - 1.4, WHITE, 0.25, ` opacity="0.7"`));
  }
  out.push(path(`M-1.45 ${EYE_Y - 0.7} Q0 ${EYE_Y - 1.6} 1.45 ${EYE_Y - 0.7}`, "none", frame, 0.5));
  return out.join("");
}

/** The head print, all the way round: the face at the front, a buzz cut or short hair all over. */
export function facePrint(spec: FigureSpec): string {
  const skin = c(spec.skin), hair = c(spec.hairColor);
  const rand = rng(`${spec.name}|${spec.face}|${spec.skin}`);
  const line0: RGB = [16, 14, 14];
  const dark = lum(skin) < 0.3;
  const browCol = dark ? line0 : lum(hair) > 0.5 ? mix(hair, BLACK, 0.45) : lum(hair) > 0.25 ? mix(hair, BLACK, 0.25) : hair;
  const lip: RGB | null = spec.lashes ? mix(mix(skin, [176, 64, 66], 0.6), BLACK, 0.08) : null;
  const fine = shade(skin, 0.26);
  const out: string[] = [];
  // soft cheek warmth and a chin shadow, the way printed faces suggest form
  out.push(`<defs><radialGradient id="ck"><stop offset="0" stop-color="#e2735e" stop-opacity="0.22"/><stop offset="1" stop-color="#e2735e" stop-opacity="0"/></radialGradient></defs>`);
  if (spec.face !== "shy") for (const s of [-1, 1]) out.push(`<ellipse cx="${s * 6.6}" cy="${MOUTH_Y - 1.6}" rx="2.4" ry="1.6" fill="url(#ck)"/>`);
  // a buzz cut: short hair printed all round the head
  if (spec.hair === "buzz cut") {
    const hc = mix(hair, skin, 0.35);
    out.push(path(`M-42 0 L42 0 L42 9.5 L13.5 9.5 Q12.5 5.4 9 4.6 Q4.5 3.9 0 3.9 Q-4.5 3.9 -9 4.6 Q-12.5 5.4 -13.5 9.5 L-42 9.5 Z`, hc));
    for (let i = 0; i < 1800; i++) { const x = -40 + rand() * 80, y = rand() * 9.5; out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.08" fill="${hex(shade(hc, 0.3))}"/>`); }
  }
  out.push(brows(spec, browCol));
  // on deep skin tones the eyes get whites, so they read from across the room
  if (dark && spec.face !== "laugh") for (const s of [-1, 1]) if (!(spec.face === "wink" && s === 1)) out.push(`<ellipse cx="${f(s * EYE_X)}" cy="${f(EYE_Y)}" rx="1.75" ry="1.85" fill="#f4f1ea"/>`);
  out.push(eyes(spec, line0, skin));
  // a small nose: two curved strokes, very light
  out.push(path(`M-0.7 ${MOUTH_Y - 2.4} q0.7 0.45 1.4 0`, "none", fine, 0.3));
  out.push(mouth(spec, line0, skin, lip));
  // smile lines and a chin dimple; deeper lines for a lived-in face
  if (["smile", "grin", "laugh", "cheeky", "wink"].includes(spec.face)) for (const s of [-1, 1]) out.push(path(`M${s * 5.4} ${MOUTH_Y - 2.1} q${s * 0.6} 1.1 ${s * 0.1} 2.2`, "none", fine, 0.3));
  if (spec.lines) {
    for (const s of [-1, 1]) {
      out.push(path(`M${s * 6.0} ${EYE_Y - 0.5} l${s * 1.1} -0.4 M${s * 6.1} ${EYE_Y + 0.4} l${s * 1.15} 0.15 M${s * 5.9} ${EYE_Y + 1.2} l${s * 0.95} 0.55`, "none", fine, 0.26));
      out.push(path(`M${s * (EYE_X - 1.0)} ${EYE_Y + 2.2} q${s * 1.0} 0.55 ${s * 2.0} 0`, "none", fine, 0.26));
    }
    out.push(path(`M-1.6 5.0 l3.2 0 M-1.2 5.9 l2.4 0`, "none", fine, 0.24));
  }
  out.push(path(`M-0.8 ${MOUTH_Y + 4.3} q0.8 0.5 1.6 0`, "none", fine, 0.26));
  if (spec.freckles) {
    for (let i = 0; i < 18; i++) {
      const s = i % 2 ? 1 : -1;
      out.push(circle(s * (4.6 + rand() * 3.2), EYE_Y + 2.4 + rand() * 2.4, 0.2 + rand() * 0.12, mix(skin, [150, 80, 40], 0.55)));
    }
  }
  out.push(facialHair(spec, hair, skin, rand));
  out.push(glasses(spec));
  return svg("face", hex(skin), out.join(""));
}

/* ------------------------------------------------------------------ torso */

const NECK = 6.2;

interface Palette { top: RGB; pc: RGB; skin: RGB; legs: RGB; tie: RGB; line: RGB; fold: RGB; hi: RGB }

function palette(spec: FigureSpec): Palette {
  const top = c(spec.torso), pc = c(spec.printColor);
  return { top, pc, skin: c(spec.skin), legs: c(spec.legs), tie: c(spec.tie ?? (spec.printColor === spec.torso ? "red" : spec.printColor)), line: ink(top), fold: shade(top, 0.28), hi: light(top, 0.22) };
}

/** Folds and seams most tops share: shoulder seams, under-arm folds and a soft hem. */
function folds(p: Palette, hem = true): string {
  const o: string[] = [];
  for (const s of [-1, 1]) {
    o.push(path(`M${s * 13.2} 3.6 q${s * 1.5} 4.5 ${s * 0.6} 9`, "none", p.fold, 0.3, ` opacity="0.75"`));
    o.push(path(`M${s * 15.4} 18 q${s * -2.6} 3 ${s * -3.4} 7.5`, "none", p.fold, 0.28, ` opacity="0.6"`));
    o.push(path(`M${s * 10.5} 26.5 q${s * -1.6} 2.2 ${s * -1.2} 4.6`, "none", p.fold, 0.26, ` opacity="0.6"`));
  }
  if (hem) o.push(line(-19, 30.4, 19, 30.4, p.fold, 0.3, ` opacity="0.7"`));
  return o.join("");
}

function crewNeck(p: Palette, trim: RGB, rib = false): string {
  const d = `M${-NECK - 1.4} 0 Q${-NECK} 3.6 0 3.8 Q${NECK} 3.6 ${NECK + 1.4} 0 L${NECK} 0 Q${NECK - 0.6} 2.3 0 2.4 Q${-NECK + 0.6} 2.3 ${-NECK} 0 Z`;
  let s = path(d, trim, shade(trim, 0.35), 0.18);
  if (rib) for (let x = -6.5; x <= 6.5; x += 0.8) s += line(x, 1.9 - Math.abs(x) * 0.05, x * 1.05, 3.4 - Math.abs(x) * 0.08, shade(trim, 0.25), 0.12);
  void p;
  return s;
}

function shirtCollar(col: RGB, lineCol: RGB, open = false): string {
  // two pointed collar wings around the neck
  const o: string[] = [];
  for (const s of [-1, 1]) o.push(path(`M${s * 0.2} ${open ? 3.6 : 2.4} L${s * (NECK + 1.6)} 0 L${s * (NECK + 2.8)} 1.2 L${s * 4.4} 5.6 Z`, col, lineCol, 0.28));
  return o.join("");
}

function buttons(x: number, ys: number[], col: RGB, r = 0.55): string {
  return ys.map((y) => circle(x, y, r, col) + circle(x - r * 0.25, y - r * 0.25, r * 0.35, light(col, 0.5))).join("");
}

function tieShape(p: Palette, y0 = 3.4, len = 18): string {
  const t = p.tie, td = shade(t, 0.35), stripe = light(t, 0.35);
  const knot = path(`M-1.25 ${y0} L1.25 ${y0} L0.85 ${y0 + 2.1} L-0.85 ${y0 + 2.1} Z`, t, td, 0.2);
  const blade = `M-0.85 ${y0 + 2.1} L0.85 ${y0 + 2.1} L2.0 ${y0 + len - 2} L0 ${y0 + len} L-2.0 ${y0 + len - 2} Z`;
  let s = path(blade, t, td, 0.22);
  s += `<clipPath id="tie"><path d="${blade}"/></clipPath><g clip-path="url(#tie)">`;
  for (let y = y0 + 3; y < y0 + len; y += 2.2) s += line(-3, y, 3, y + 1.8, stripe, 0.4, ` opacity="0.8"`);
  s += `</g>` + knot;
  return s;
}

function pocket(x: number, y: number, w: number, h: number, p: Palette, flap = false, col?: RGB): string {
  const lc = col ?? p.fold;
  let s = path(`M${x - w / 2} ${y} L${x + w / 2} ${y} L${x + w / 2} ${y + h - 0.6} L${x} ${y + h} L${x - w / 2} ${y + h - 0.6} Z`, "none", lc, 0.28);
  s += path(`M${x - w / 2 + 0.4} ${y + 0.4} L${x + w / 2 - 0.4} ${y + 0.4}`, "none", lc, 0.15, ` stroke-dasharray="0.4 0.35"`);
  if (flap) s += path(`M${x - w / 2 - 0.2} ${y - 0.3} L${x + w / 2 + 0.2} ${y - 0.3} L${x + w / 2 + 0.2} ${y + 1.6} L${x} ${y + 2.4} L${x - w / 2 - 0.2} ${y + 1.6} Z`, "none", lc, 0.28) + buttons(x, [y + 1.6], col ? col : p.line, 0.35);
  return s;
}

function zip(x: number, y0: number, y1: number, col: RGB): string {
  let s = line(x, y0, x, y1, col, 0.55);
  for (let y = y0 + 0.4; y < y1; y += 0.55) s += line(x - 0.35, y, x + 0.35, y, shade(col, 0.4), 0.12);
  s += path(`M${x - 0.55} ${y0 + 1.6} L${x + 0.55} ${y0 + 1.6} L${x + 0.35} ${y0 + 3.6} L${x - 0.35} ${y0 + 3.6} Z`, light(col, 0.25), shade(col, 0.4), 0.15);
  return s;
}

function heartPath(x: number, y: number, s: number) {
  return `M${x} ${y + s * 0.9} C${x - s * 1.3} ${y} ${x - s * 0.9} ${y - s * 0.9} ${x} ${y - s * 0.35} C${x + s * 0.9} ${y - s * 0.9} ${x + s * 1.3} ${y} ${x} ${y + s * 0.9} Z`;
}
function starPath(x: number, y: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; pts.push(`${f(x + Math.cos(a) * rr)} ${f(y + Math.sin(a) * rr)}`); }
  return `M${pts.join(" L")} Z`;
}

/** The front of the torso. */
export function torsoFrontPrint(spec: FigureSpec): string {
  const p = palette(spec);
  const o: string[] = [];
  const kind = spec.print;
  const shirt = p.pc;
  switch (kind) {
    case "plain":
      break;
    case "t-shirt":
      o.push(folds(p), crewNeck(p, shade(p.top, 0.14)));
      break;
    case "v-neck":
      o.push(folds(p));
      o.push(path(`M${-NECK - 0.6} 0 L0 8.8 L${NECK + 0.6} 0 Z`, p.skin));
      o.push(path(`M${-NECK - 1.6} 0 L0 10 L${NECK + 1.6} 0`, "none", shade(p.top, 0.15), 1.3));
      o.push(path(`M${-NECK - 0.8} 0 L0 9 L${NECK + 0.8} 0`, "none", p.line, 0.22));
      break;
    case "collared shirt":
    case "shirt and tie": {
      o.push(folds(p));
      o.push(line(0, 4.5, 0, 31, p.fold, 0.28), line(0.9, 4.5, 0.9, 31, p.fold, 0.18));
      if (kind === "shirt and tie") o.push(tieShape(p, 3.2, 17));
      else o.push(path(`M-1.8 0.6 L0 4.6 L1.8 0.6 Z`, p.skin), buttons(0.45, [7, 12, 17, 22, 27], light(p.top, 0.5), 0.42));
      o.push(shirtCollar(light(p.top, 0.06), p.line, kind !== "shirt and tie"));
      o.push(pocket(-8.6, 9.2, 5.4, 5.6, p));
      break;
    }
    case "sweater": {
      o.push(folds(p, false), crewNeck(p, shade(p.top, 0.12), true));
      // a cable knit down the middle and ribbing at the hem
      for (let y = 6; y < 26; y += 2.4) o.push(path(`M-1.2 ${y} q1.2 1.2 0 2.4 M1.2 ${y} q-1.2 1.2 0 2.4`, "none", p.pc, 0.45), path(`M-4.4 ${y} l0 2.4 M4.4 ${y} l0 2.4`, "none", p.fold, 0.25));
      for (let x = -19; x <= 19; x += 0.9) o.push(line(x, 27.6, x, 32, p.fold, 0.16));
      o.push(line(-19, 27.6, 19, 27.6, p.fold, 0.3));
      break;
    }
    case "hoodie": {
      o.push(folds(p));
      // the hood bunched round the neck, lined in the print colour
      o.push(path(`M${-NECK - 4.6} 0 Q${-NECK - 3.6} 7.2 0 7.8 Q${NECK + 3.6} 7.2 ${NECK + 4.6} 0 Z`, shade(p.top, 0.08), p.line, 0.3));
      o.push(path(`M${-NECK - 1.6} 0 Q${-NECK} 4.8 0 5.2 Q${NECK} 4.8 ${NECK + 1.6} 0 Z`, p.pc, p.line, 0.25));
      o.push(path(`M${-NECK - 1.5} 0.1 Q${-NECK + 0.3} 3.2 0 3.5 Q${NECK - 0.3} 3.2 ${NECK + 1.5} 0.1`, "none", shade(p.pc, 0.3), 0.3));
      // drawstrings with tips
      for (const s of [-1, 1]) { o.push(path(`M${s * 2.4} 6.6 q${s * 0.6} 4.5 ${s * 0.3} 8.6`, "none", p.pc, 0.45)); o.push(`<rect x="${f(s * 2.7 - 0.35)}" y="15" width="0.7" height="1.3" rx="0.3" fill="${hex(shade(p.pc, 0.3))}"/>`); }
      // kangaroo pocket
      o.push(path(`M-9.5 20 L9.5 20 L12.5 29.8 L-12.5 29.8 Z`, "none", p.line, 0.3));
      o.push(path(`M-9.1 20.5 L9.1 20.5`, "none", p.fold, 0.15, ` stroke-dasharray="0.4 0.35"`));
      for (const s of [-1, 1]) o.push(path(`M${s * 9.5} 20 Q${s * 12.4} 22.5 ${s * 12.8} 26`, "none", p.fold, 0.3));
      for (let x = -19; x <= 19; x += 0.9) o.push(line(x, 30.6, x, 32, p.fold, 0.14));
      break;
    }
    case "zip jacket": {
      o.push(folds(p));
      o.push(path(`M-${NECK + 2} 0 L${NECK + 2} 0 L${NECK + 1.3} 3.2 L-${NECK + 1.3} 3.2 Z`, shade(p.top, 0.12), p.line, 0.25));
      o.push(path(`M-3 3.2 L0 6 L3 3.2 Z`, shirt));
      o.push(zip(0, 3, 31.5, mix(p.pc, [180, 180, 186], 0.5)));
      for (const s of [-1, 1]) {
        o.push(path(`M${s * 13.5} 4 Q${s * 9} 9 ${s * 5} 10`, "none", p.pc, 0.6), path(`M${s * 13.5} 4.8 Q${s * 9} 9.8 ${s * 5} 10.8`, "none", p.pc, 0.25));
        o.push(path(`M${s * 6} 21 L${s * 9.5} 27`, "none", p.line, 0.5), path(`M${s * 6.1} 21.2 L${s * 9.6} 27.2`, "none", light(p.top, 0.3), 0.15));
      }
      for (let x = -19; x <= 19; x += 0.9) o.push(line(x, 30.4, x, 32, p.fold, 0.14));
      break;
    }
    case "open jacket":
    case "jacket":
    case "suit":
    case "suit and tie":
    case "lab coat": {
      const inner = kind === "lab coat" ? p.pc : kind === "suit" || kind === "suit and tie" ? (spec.printColor === spec.torso ? WHITE : p.pc) : p.pc;
      const openW = kind === "suit" || kind === "suit and tie" ? 0 : 1;
      // the shirt or top under the jacket
      const vBottom = kind === "lab coat" ? 18 : kind === "open jacket" || kind === "jacket" ? 32 : 17;
      o.push(path(`M${-NECK - 1.4} 0 L${NECK + 1.4} 0 L${2 + openW * 4} ${vBottom} L${-2 - openW * 4} ${vBottom} Z`, inner));
      if (kind === "suit and tie" || (kind === "lab coat" && spec.tie)) o.push(tieShape(p, 2.6, Math.min(vBottom - 1, 15.5)));
      else if (kind === "suit" || kind === "lab coat") o.push(shirtCollar(inner, ink(inner), true), path(`M-1.4 0.6 L0 3.6 L1.4 0.6 Z`, p.skin), buttons(0, [6.5, 10.5, 14.5], shade(inner, 0.25), 0.32));
      else o.push(crewNeck(p, shade(inner, 0.12)), path(`M-3.5 12 q3.5 1.5 7 0`, "none", shade(inner, 0.2), 0.3, ` opacity="0.7"`));
      if (kind === "suit and tie") o.push(shirtCollar(inner, ink(inner)));
      // lapels: notched for suits and coats, a simple turned edge for jackets
      for (const s of [-1, 1]) {
        const tip = kind === "jacket" || kind === "open jacket" ? `M${s * (NECK + 1.4)} 0 L${s * (NECK + 3.4)} 0 L${s * 8.2} 9 L${s * (2.2 + openW * 4)} ${Math.min(vBottom, 20)} L${s * (2 + openW * 4)} ${Math.min(vBottom, 18)} Z`
          : `M${s * (NECK + 1.4)} 0 L${s * (NECK + 3.6)} 0 L${s * (NECK + 3.2)} 4.4 L${s * 10.6} 4.6 L${s * 9.4} 9.4 L${s * (2.2 + openW * 4)} ${vBottom} L${s * (2 + openW * 4)} ${vBottom - 1.5} Z`;
        o.push(path(tip, shade(p.top, 0.12), p.line, 0.3));
        o.push(path(`M${s * (NECK + 3.4)} 0.4 L${s * 8.6} 8.6`, "none", p.hi, 0.18, ` opacity="0.7"`));
      }
      o.push(line(-2 - openW * 4, vBottom, -2.4 - openW * 4, 32, p.line, 0.3), line(2 + openW * 4, vBottom, 2.4 + openW * 4, 32, p.line, 0.3));
      if (!openW) o.push(buttons(-0.8, [20.5, 25.5], shade(p.top, 0.45), 0.55));
      else if (kind === "jacket") o.push(buttons(-6.8, [12, 18, 24, 29.5], shade(p.top, 0.45), 0.5));
      // pockets: a breast pocket (with a square of colour on suits), and two hip pockets
      o.push(path(`M7.6 11.2 L12.4 10.6`, "none", p.line, 0.35));
      if (kind === "suit" || kind === "suit and tie") o.push(path(`M8.3 11.1 L9.3 9.6 L10.4 10.6 L11.4 9.3 L11.9 10.8 Z`, light(p.tie, 0.1)));
      if (kind === "lab coat") { o.push(path(`M7.4 11 L12.6 11 L12.6 16 L7.4 16 Z`, "none", p.fold, 0.3)); o.push(line(8.6, 8.8, 8.6, 12, [40, 70, 160], 0.5), line(10, 9.2, 10, 12, [190, 40, 40], 0.5), circle(8.6, 8.8, 0.3, [180, 180, 180])); }
      for (const s of [-1, 1]) o.push(path(`M${s * 8.5} 24.6 L${s * 14} 24.2`, "none", p.line, 0.35), path(`M${s * 8.5} 24.6 L${s * 8.6} 25.8 L${s * 14} 25.4 L${s * 14} 24.2`, "none", p.fold, 0.22));
      o.push(folds(p, false));
      break;
    }
    case "stripes": {
      o.push(`<clipPath id="tor"><path d="M-14.2 0 L14.2 0 L19 29 L19 32 L-19 32 L-19 29 Z"/></clipPath><g clip-path="url(#tor)">`);
      for (let y = 4.5; y < 32; y += 3.6) o.push(`<rect x="-20" y="${f(y)}" width="40" height="1.7" fill="${hex(p.pc)}"/>`);
      o.push(`</g>`, folds(p), crewNeck(p, shade(p.top, 0.12)));
      break;
    }
    case "dress": {
      // a bodice with a scooped neckline, a sweetheart seam, lacing and a waist sash
      o.push(path(`M${-NECK - 2.4} 0 Q0 9.5 ${NECK + 2.4} 0 Z`, p.skin));
      o.push(path(`M${-NECK - 2.4} 0 Q0 9.5 ${NECK + 2.4} 0`, "none", p.pc, 0.9));
      o.push(path(`M-9.5 7 Q-5 13 0 11.6 Q5 13 9.5 7`, "none", p.pc, 0.35));
      o.push(path(`M0 11.6 L0 25.6`, "none", p.fold, 0.3));
      for (let y = 13.5; y < 24; y += 2.2) o.push(path(`M-1.4 ${y} L1.4 ${y + 1.6} M1.4 ${y} L-1.4 ${y + 1.6}`, "none", p.pc, 0.25));
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) o.push(path(`M${s * (5 + i * 2.6)} ${14 + i * 0.8} q${s * 1.2} 4 ${s * 0.4} 9`, "none", p.fold, 0.25, ` opacity="0.7"`));
      o.push(`<rect x="-20" y="26.2" width="40" height="3.2" fill="${hex(p.pc)}"/>`, line(-20, 26.2, 20, 26.2, shade(p.pc, 0.3), 0.2), line(-20, 29.4, 20, 29.4, shade(p.pc, 0.3), 0.2));
      o.push(path(`M-1.6 26.6 L1.6 26.6 L1.6 29 L-1.6 29 Z`, light(p.pc, 0.3), shade(p.pc, 0.35), 0.2));
      break;
    }
    case "overalls": {
      // the bib and straps (in the legs' colour) over a top
      const d = p.legs, dl = ink(d), dd = shade(d, 0.25);
      o.push(folds(p, false), crewNeck(p, shade(p.top, 0.12)));
      o.push(path(`M-9 13 L9 13 L10 32 L-10 32 Z`, d, dl, 0.3));
      o.push(path(`M-8.4 13.6 L8.4 13.6 L9.3 31.5`, "none", light(d, 0.4), 0.15, ` stroke-dasharray="0.45 0.35"`));
      for (const s of [-1, 1]) {
        o.push(path(`M${s * 11.5} 0 L${s * 14} 0 L${s * 9.6} 14.2 L${s * 7.4} 14.2 Z`, d, dl, 0.28));
        o.push(circle(s * 8.4, 13.4, 0.75, [196, 166, 92]), circle(s * 8.2, 13.2, 0.28, [240, 220, 160]));
      }
      o.push(pocket(0, 17, 7.4, 6.2, p, false, dd));
      o.push(line(-1.1, 17.3, -1.1, 22, dd, 0.2));
      break;
    }
    case "armour": {
      const m = mix(p.top, WHITE, 0.15), md = shade(p.top, 0.35);
      o.push(path(`M-12.5 2 Q0 0 12.5 2 L13.5 18 Q0 23 -13.5 18 Z`, m, md, 0.35));
      o.push(path(`M-11 3.2 Q-4 2 -2 8`, "none", WHITE, 0.4, ` opacity="0.6"`));
      for (let i = 0; i < 3; i++) o.push(path(`M-15 ${20 + i * 3.6} Q0 ${24.5 + i * 3.6} 15 ${20 + i * 3.6}`, "none", md, 0.4));
      for (const s of [-1, 1]) for (const y of [4, 9, 14]) o.push(circle(s * 11.6, y, 0.45, md));
      // an emblem: a shield with a star
      o.push(path(`M-4 6 L4 6 L4 11 Q4 15 0 16.6 Q-4 15 -4 11 Z`, p.pc, shade(p.pc, 0.4), 0.3));
      o.push(path(starPath(0, 10.6, 2.2), light(p.pc, 0.6)));
      break;
    }
    case "sports top": {
      o.push(folds(p));
      for (const s of [-1, 1]) o.push(path(`M${s * 14.2} 0 L${s * 16.2} 0 L${s * 19.6} 32 L${s * 16.4} 32 Z`, p.pc));
      o.push(path(`M${-NECK - 1} 0 L0 5.5 L${NECK + 1} 0`, "none", p.pc, 1.2));
      o.push(path(`M${-NECK - 0.2} 0 L0 4.4 L${NECK + 0.2} 0 Z`, shade(p.top, 0.25)));
      const n = String((spec.name.length * 7 + 3) % 99 || 9);
      o.push(`<text x="0" y="24" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="12" fill="${hex(p.pc)}" stroke="${hex(shade(p.pc, 0.4))}" stroke-width="0.25">${n}</text>`);
      break;
    }
    case "space suit": {
      const panel: RGB = [70, 74, 82];
      o.push(folds(p, false), crewNeck(p, shade(p.top, 0.2)));
      for (const s of [-1, 1]) o.push(path(`M${s * 9} 0 L${s * 11.5} 0 L${s * 7.5} 31 L${s * 5} 31 Z`, shade(p.top, 0.22), p.line, 0.2));
      o.push(`<rect x="-5.8" y="8" width="11.6" height="9" rx="0.8" fill="${hex(panel)}" stroke="${hex(p.line)}" stroke-width="0.25"/>`);
      const lights: RGB[] = [[230, 60, 60], [250, 200, 40], [70, 190, 90], [60, 140, 230]];
      lights.forEach((l, i) => o.push(circle(-3.6 + i * 2.4, 10.4, 0.7, l)));
      o.push(`<rect x="-4.6" y="12.6" width="9.2" height="2.6" rx="0.4" fill="#9fd8ff"/>`, line(-3.8, 13.9, 3.8, 13.9, [40, 120, 200], 0.25));
      // an original mission patch: a ringed planet
      o.push(circle(-11, 22.5, 3, p.pc), circle(-11, 22.5, 1.5, light(p.pc, 0.5)), `<ellipse cx="-11" cy="22.5" rx="3.6" ry="0.9" fill="none" stroke="${hex(WHITE)}" stroke-width="0.35" transform="rotate(-18 -11 22.5)"/>`);
      o.push(`<rect x="-20" y="27" width="40" height="2.4" fill="${hex(shade(p.top, 0.22))}"/>`, `<rect x="-1.6" y="26.6" width="3.2" height="3.2" rx="0.4" fill="#c9ccd2" stroke="${hex(p.line)}" stroke-width="0.2"/>`);
      break;
    }
    case "heart":
    case "star":
    case "initial": {
      o.push(folds(p), crewNeck(p, shade(p.top, 0.12)));
      if (kind === "heart") o.push(path(heartPath(0, 15, 5.4), p.pc, shade(p.pc, 0.35), 0.3), path(`M-3.4 12.4 q1 -1.8 2.6 -1.2`, "none", WHITE, 0.45, ` opacity="0.7"`));
      if (kind === "star") o.push(path(starPath(0, 15.5, 7), p.pc, shade(p.pc, 0.35), 0.3), path(starPath(0, 15.5, 3.6), light(p.pc, 0.45)));
      if (kind === "initial") {
        const ch = (spec.initial || spec.name[0] || "W").toUpperCase().replace(/[<>&"']/g, "");
        // a varsity letter: the letter in the print colour, outlined in a darker tone, with a drop shadow
        const t = (dx: number, dy: number, fill: RGB, extra = "") => `<text x="${dx}" y="${f(21 + dy)}" text-anchor="middle" font-family="Arial Black, 'Arial', sans-serif" font-weight="900" font-size="15"${extra} fill="${hex(fill)}">${ch}</text>`;
        o.push(t(0.6, 0.6, shade(p.top, 0.35)), t(0, 0, p.pc, ` stroke="${hex(lum(p.pc) > 0.6 ? shade(p.top, 0.5) : WHITE)}" stroke-width="0.9" paint-order="stroke"`));
      }
      break;
    }
  }
  return svg("torsoFront", hex(p.top), o.join(""));
}

/** The back of the torso. */
export function torsoBackPrint(spec: FigureSpec): string {
  const p = palette(spec);
  const o: string[] = [];
  const kind = spec.print;
  if (kind !== "plain") {
    o.push(path(`M-14 5 Q0 7.5 14 5`, "none", p.fold, 0.25, ` opacity="0.7"`));
    for (const s of [-1, 1]) o.push(path(`M${s * 12} 14 q${s * 2} 5 ${s * 1} 12`, "none", p.fold, 0.25, ` opacity="0.6"`));
  }
  if (kind === "hoodie") {
    o.push(path(`M-10.5 0 Q-11.5 9 0 13.5 Q11.5 9 10.5 0 Z`, shade(p.top, 0.06), p.line, 0.3), path(`M0 1 L0 12.6`, "none", p.fold, 0.25));
  } else if (kind === "overalls") {
    const d = p.legs, dl = ink(d);
    o.push(path(`M-12 0 L-9.5 0 L2 17 L-0.5 17 Z`, d, dl, 0.28), path(`M12 0 L9.5 0 L-2 17 L0.5 17 Z`, d, dl, 0.28), path(`M-8 17 L8 17 L9 32 L-9 32 Z`, d, dl, 0.3));
  } else if (["suit", "suit and tie", "jacket", "open jacket", "lab coat", "zip jacket"].includes(kind)) {
    o.push(path(`M-${NECK + 1.5} 0 Q0 3 ${NECK + 1.5} 0`, "none", p.line, 0.3), line(0, 18, 0, 32, p.line, 0.3));
    if (kind === "lab coat") o.push(path(`M-9 22 L9 22`, "none", p.line, 0.3), buttons(-6, [22.6], p.line, 0.4), buttons(6, [22.6], p.line, 0.4));
  } else if (kind === "dress") {
    o.push(path(`M${-NECK - 1.5} 0 Q0 6 ${NECK + 1.5} 0 Z`, p.skin));
    for (let y = 8; y < 24; y += 2.4) o.push(path(`M-1.4 ${y} L1.4 ${y + 1.8} M1.4 ${y} L-1.4 ${y + 1.8}`, "none", p.pc, 0.25));
    o.push(`<rect x="-20" y="26.2" width="40" height="3.2" fill="${hex(p.pc)}"/>`, path(`M-2 27.8 q-3 2 -4 4.5 M2 27.8 q3 2 4 4.5`, "none", p.pc, 0.9));
  } else if (kind === "armour") {
    o.push(path(`M-12.5 2 Q0 0 12.5 2 L13.5 20 Q0 23 -13.5 20 Z`, mix(p.top, WHITE, 0.12), shade(p.top, 0.35), 0.35));
  } else if (kind === "sports top") {
    const n = String((spec.name.length * 7 + 3) % 99 || 9);
    o.push(`<text x="0" y="12" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="4.2" fill="${hex(p.pc)}">${spec.name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 10)}</text>`);
    o.push(`<text x="0" y="27" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="14" fill="${hex(p.pc)}">${n}</text>`);
  } else if (kind === "space suit") {
    o.push(`<rect x="-10" y="4" width="20" height="22" rx="2" fill="${hex(shade(p.top, 0.12))}" stroke="${hex(p.line)}" stroke-width="0.3"/>`, line(-6, 8, 6, 8, p.line, 0.3), line(-6, 11, 6, 11, p.line, 0.3));
  } else if (kind === "stripes") {
    for (let y = 4.5; y < 32; y += 3.6) o.push(`<rect x="-20" y="${f(y)}" width="40" height="1.7" fill="${hex(p.pc)}"/>`);
  } else if (kind === "sweater") {
    for (let x = -19; x <= 19; x += 0.9) o.push(line(x, 27.6, x, 32, p.fold, 0.16));
  }
  return svg("torsoBack", hex(p.top), o.join(""));
}

/* ------------------------------------------------------------------ arms */

/** The arm: sleeve length, cuffs, stripes; short sleeves show skin below the hem. */
export function armPrint(spec: FigureSpec): string {
  const p = palette(spec);
  const short = spec.arms && spec.arms === spec.skin;
  const sleeve = p.top;
  const o: string[] = [];
  const bg = short ? p.skin : sleeve;
  const A = PRINT_AREAS.arm;
  const full = (y0: number, y1: number, col: RGB, extra = "") => `<rect x="${A.x - 1}" y="${f(y0)}" width="${A.w + 2}" height="${f(y1 - y0)}" fill="${hex(col)}"${extra}/>`;
  if (short) {
    o.push(full(A.y, 9.5, sleeve));
    o.push(full(8.6, 9.5, shade(sleeve, 0.2)));
    o.push(line(A.x, 9.5, A.x + A.w, 9.5, shade(sleeve, 0.35), 0.25));
  } else {
    const kind = spec.print;
    if (kind === "stripes") for (let y = 3; y < 20; y += 3.6) o.push(full(y, y + 1.7, p.pc));
    if (kind === "sports top") o.push(`<rect x="-1.4" y="${A.y}" width="2.8" height="24" fill="${hex(p.pc)}"/>`);
    if (kind === "space suit") o.push(circle(0, 3, 2.2, p.pc), circle(0, 3, 1.1, light(p.pc, 0.5)));
    // cuffs
    const cuff = kind === "hoodie" || kind === "sweater" || kind === "zip jacket" ? shade(sleeve, 0.12) : kind === "suit" || kind === "suit and tie" ? c(spec.printColor === spec.torso ? "white" : spec.printColor) : null;
    if (cuff) {
      o.push(full(18.6, 24, cuff), line(A.x, 18.6, A.x + A.w, 18.6, shade(sleeve, 0.35), 0.2));
      if (kind === "hoodie" || kind === "sweater") for (let x = A.x; x < A.x + A.w; x += 0.8) o.push(line(x, 18.8, x, 22, shade(sleeve, 0.28), 0.12));
    }
    // a fold at the elbow
    o.push(path(`M-14 10.5 q3 1.5 6 0.5 M-13 12.4 q2.5 1 5 0.3`, "none", p.fold, 0.25, ` opacity="0.6"`));
  }
  return svg("arm", hex(bg), o.join(""));
}

/* ------------------------------------------------------------------ hips and legs */

const LEG_X = [-10.5, 10.5];
const TOE_TOP = 64.5;

function shoesFront(col: RGB): string {
  const o: string[] = [];
  for (const x of LEG_X) {
    o.push(path(`M${x - 9} ${TOE_TOP} Q${x} ${TOE_TOP - 2.2} ${x + 9} ${TOE_TOP} L${x + 9} 72 L${x - 9} 72 Z`, col, shade(col, 0.35), 0.25));
    o.push(`<rect x="${x - 9}" y="70" width="18" height="2" fill="${hex(lum(col) > 0.6 ? mix(col, BLACK, 0.12) : mix(col, WHITE, 0.75))}"/>`);
    for (let i = 0; i < 3; i++) o.push(line(x - 2.2, TOE_TOP + 0.6 + i * 1.5, x + 2.2, TOE_TOP + 0.6 + i * 1.5, lum(col) > 0.6 ? shade(col, 0.4) : light(col, 0.6), 0.32));
  }
  return o.join("");
}

/** The front of the hips and legs. */
export function lowerFrontPrint(spec: FigureSpec): string {
  const p = palette(spec);
  const kind = spec.print;
  const legs = kind === "dress" ? p.top : p.legs;
  const line0 = ink(legs), fold = shade(legs, 0.28), hi = light(legs, 0.3);
  const o: string[] = [];
  const jeans = (["dark blue", "medium blue", "sand blue", "blue", "bright blue", "dark azure"] as string[]).includes(spec.legs) && !["suit", "suit and tie", "space suit", "armour"].includes(kind);
  const belt = ["collared shirt", "shirt and tie", "jacket", "open jacket", "t-shirt", "v-neck", "stripes", "heart", "star", "initial", "sweater"].includes(kind);
  if (kind === "dress") {
    // the skirt: folds that flare toward the hem, a print-colour hem band with scallops
    for (let i = -3; i <= 3; i++) o.push(path(`M${i * 2.6} 36 Q${i * 3.4} 52 ${i * 5.6} 70`, "none", fold, 0.35, ` opacity="0.8"`));
    o.push(`<rect x="-20" y="64.5" width="40" height="7.5" fill="${hex(p.pc)}"/>`);
    for (let x = -19; x < 20; x += 3) o.push(path(`M${x} 64.5 q1.5 -2 3 0`, p.pc));
    for (let x = -18; x < 20; x += 3) o.push(circle(x, 68.2, 0.7, light(p.pc, 0.6)));
    o.push(line(-20, 34, 20, 34, p.pc, 0.9));
    return svg("lowerFront", hex(legs), o.join(""));
  }
  if (kind === "overalls") {
    o.push(pocket(-10.5, 40, 6.5, 5.5, p, false, fold), pocket(10.5, 40, 6.5, 5.5, p, false, fold));
    o.push(line(0, 32, 0, 40, fold, 0.3));
    o.push(line(-17, 52, -14, 52, fold, 0.3));
  } else if (kind === "space suit") {
    for (const x of LEG_X) o.push(`<rect x="${x - 5.5}" y="52" width="11" height="6" rx="1.6" fill="${hex(shade(legs, 0.18))}" stroke="${hex(line0)}" stroke-width="0.25"/>`, pocket(x + (x < 0 ? -2 : 2), 41, 5, 5, p, true, fold));
    o.push(`<rect x="-20" y="32.4" width="40" height="2.6" fill="${hex(shade(legs, 0.2))}"/>`);
  } else if (kind === "armour") {
    for (const x of LEG_X) for (let i = 0; i < 2; i++) o.push(path(`M${x - 7} ${37 + i * 4} L${x + 7} ${37 + i * 4} L${x + 6.5} ${41 + i * 4} L${x - 6.5} ${41 + i * 4} Z`, mix(c(spec.torso), WHITE, 0.15), shade(c(spec.torso), 0.35), 0.3));
  } else {
    // trousers: a fly seam, curved front pockets, a crease down each leg
    o.push(path(`M0 33 L0 40 Q0 41.6 -1.6 42.4`, "none", fold, 0.3));
    for (const s of [-1, 1]) {
      o.push(path(`M${s * 17.8} 36 Q${s * 12.5} 37 ${s * 11.5} 42.5`, "none", line0, 0.3));
      if (jeans) o.push(path(`M${s * 17.6} 36.7 Q${s * 13} 37.7 ${s * 12.2} 42.7`, "none", [214, 170, 90], 0.16, ` stroke-dasharray="0.45 0.35"`), line(s * 1.2, 33, s * 1.2, 40.5, [214, 170, 90], 0.16, ` stroke-dasharray="0.45 0.35"`));
      const x = s * 10.5;
      o.push(path(`M${x + s * 0.6} 46 Q${x} 54 ${x - s * 0.3} 62`, "none", fold, 0.3, ` opacity="${kind === "suit" || kind === "suit and tie" ? 0.9 : 0.55}"`));
      o.push(path(`M${x + s * 4.5} 50 q${s * -1.5} 1.6 ${s * -3.6} 1.8`, "none", fold, 0.25, ` opacity="0.5"`));
    }
  }
  if (belt || kind === "zip jacket" || kind === "hoodie" || kind === "suit" || kind === "suit and tie") {
    const bc: RGB = kind === "suit" || kind === "suit and tie" ? [30, 28, 28] : jeans ? [92, 54, 30] : shade(legs, 0.45);
    o.push(`<rect x="-20" y="32.6" width="40" height="2.4" fill="${hex(bc)}"/>`, line(-20, 32.9, 20, 32.9, light(bc, 0.25), 0.12));
    o.push(`<rect x="-1.7" y="32.2" width="3.4" height="3.2" rx="0.4" fill="none" stroke="#c9b27a" stroke-width="0.55"/>`, line(-0.3, 33.4, 1.2, 33.4, [201, 178, 122], 0.3));
    for (const x of [-13, -6.5, 6.5, 13]) o.push(`<rect x="${x - 0.5}" y="32.3" width="1" height="3" fill="${hex(shade(legs, 0.18))}"/>`);
  }
  void hi;
  if (spec.shoes) o.push(shoesFront(c(spec.shoes)));
  return svg("lowerFront", hex(legs), o.join(""));
}

/** The back of the hips and legs: back pockets, the skirt, the heels of the shoes. */
export function lowerBackPrint(spec: FigureSpec): string {
  const p = palette(spec);
  const legs = spec.print === "dress" ? p.top : p.legs;
  const fold = shade(legs, 0.28);
  const o: string[] = [];
  if (spec.print === "dress") {
    for (let i = -3; i <= 3; i++) o.push(path(`M${i * 2.6} 36 Q${i * 3.4} 52 ${i * 5.6} 70`, "none", fold, 0.35, ` opacity="0.8"`));
    o.push(`<rect x="-20" y="64.5" width="40" height="7.5" fill="${hex(p.pc)}"/>`);
  } else {
    for (const x of LEG_X) o.push(pocket(x, 38, 6.4, 5.6, p, false, fold));
    if (spec.shoes) { const sc = c(spec.shoes); for (const x of LEG_X) o.push(`<rect x="${x - 9}" y="66" width="18" height="6" fill="${hex(sc)}"/>`); }
  }
  return svg("lowerBack", hex(legs), o.join(""));
}

/** The sides of the hips and legs (forward is to the right). */
export function lowerSidePrint(spec: FigureSpec): string {
  const p = palette(spec);
  const legs = spec.print === "dress" ? p.top : p.legs;
  const o: string[] = [];
  if (spec.print === "dress") o.push(`<rect x="-12" y="64.5" width="24" height="7.5" fill="${hex(p.pc)}"/>`);
  else {
    o.push(line(0, 34, 1, 64, shade(legs, 0.22), 0.3, ` opacity="0.7"`));
    if (spec.print === "sports top") o.push(path(`M-0.8 34 L0.2 64 L1.6 64 L0.6 34 Z`, p.pc));
    if (spec.shoes) {
      const sc = c(spec.shoes);
      o.push(path(`M-9 66 L3 66 Q8 64.2 12 66.4 L12 72 L-9 72 Z`, sc, shade(sc, 0.35), 0.25));
      o.push(`<rect x="-9" y="70" width="21" height="2" fill="${hex(lum(sc) > 0.6 ? mix(sc, BLACK, 0.12) : mix(sc, WHITE, 0.75))}"/>`);
    }
  }
  return svg("lowerSide", hex(legs), o.join(""));
}

/** Every print of a figure, as SVG text keyed by area. */
export function figurePrints(spec: FigureSpec): Record<PrintId, string> {
  return {
    face: facePrint(spec),
    torsoFront: torsoFrontPrint(spec),
    torsoBack: torsoBackPrint(spec),
    arm: armPrint(spec),
    lowerFront: lowerFrontPrint(spec),
    lowerBack: lowerBackPrint(spec),
    lowerSide: lowerSidePrint(spec),
  };
}

/** Whether a figure's hair is printed (no hair piece fitted). */
export const printedHair = (spec: FigureSpec) => !hairPiece(spec.hair).part;
