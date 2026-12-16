/**
 * Parts and colours the design engine may use.
 * Colour ids: LDraw colour code + BrickLink colour id. RGB is for renders.
 * LDraw codes and RGB values are checked against LDConfig.ldr from the official LDraw library
 * (see scripts/verify-parts.mts). BrickLink colour ids are from memory and not checked online.
 * Mirrors the launch catalog in the technical design (parts_catalog / colors tables are seeded from this file).
 */

export type ColorName = keyof typeof COLORS;

export const COLORS = {
  red: { ldraw: 4, bricklink: 5, rgb: [180, 0, 0] },
  "dark red": { ldraw: 320, bricklink: 59, rgb: [114, 0, 18] },
  orange: { ldraw: 25, bricklink: 4, rgb: [214, 121, 35] },
  yellow: { ldraw: 14, bricklink: 3, rgb: [250, 200, 10] },
  tan: { ldraw: 19, bricklink: 2, rgb: [176, 160, 111] },
  "dark tan": { ldraw: 28, bricklink: 69, rgb: [137, 125, 98] },
  "reddish brown": { ldraw: 70, bricklink: 88, rgb: [95, 49, 9] },
  lime: { ldraw: 27, bricklink: 34, rgb: [165, 202, 24] },
  "bright green": { ldraw: 10, bricklink: 36, rgb: [88, 171, 65] },
  green: { ldraw: 2, bricklink: 6, rgb: [0, 133, 43] },
  "trans light blue": { ldraw: 43, bricklink: 15, rgb: [174, 233, 239] },
  "medium azure": { ldraw: 322, bricklink: 156, rgb: [104, 195, 226] },
  blue: { ldraw: 1, bricklink: 7, rgb: [30, 90, 168] },
  "dark blue": { ldraw: 272, bricklink: 63, rgb: [25, 50, 90] },
  "bright pink": { ldraw: 29, bricklink: 104, rgb: [255, 158, 205] },
  white: { ldraw: 15, bricklink: 1, rgb: [244, 244, 244] },
  "light gray": { ldraw: 71, bricklink: 86, rgb: [150, 150, 150] },
  "dark gray": { ldraw: 72, bricklink: 85, rgb: [100, 100, 100] },
  black: { ldraw: 0, bricklink: 11, rgb: [27, 42, 52] },
  "dark purple": { ldraw: 85, bricklink: 89, rgb: [68, 26, 145] },
  "medium lavender": { ldraw: 30, bricklink: 157, rgb: [160, 110, 185] },
  "dark azure": { ldraw: 321, bricklink: 153, rgb: [70, 155, 195] },
  "medium blue": { ldraw: 73, bricklink: 42, rgb: [115, 150, 200] },
  "dark green": { ldraw: 288, bricklink: 80, rgb: [0, 69, 26] },
  "sand green": { ldraw: 378, bricklink: 48, rgb: [112, 142, 124] },
  "olive green": { ldraw: 330, bricklink: 155, rgb: [119, 119, 78] },
  "dark orange": { ldraw: 484, bricklink: 68, rgb: [145, 80, 28] },
  "dark brown": { ldraw: 308, bricklink: 120, rgb: [53, 33, 0] },
  nougat: { ldraw: 92, bricklink: 28, rgb: [187, 128, 90] },
  "light nougat": { ldraw: 78, bricklink: 90, rgb: [255, 201, 149] },
  "pearl gold": { ldraw: 297, bricklink: 115, rgb: [170, 127, 46] },
  "flat silver": { ldraw: 179, bricklink: 95, rgb: [137, 135, 136] },
  "trans clear": { ldraw: 47, bricklink: 12, rgb: [252, 252, 252] },
  "trans red": { ldraw: 36, bricklink: 17, rgb: [201, 26, 9] },
  "trans orange": { ldraw: 57, bricklink: 98, rgb: [240, 143, 28] },
  "trans yellow": { ldraw: 46, bricklink: 19, rgb: [245, 205, 47] },
  "trans neon green": { ldraw: 42, bricklink: 16, rgb: [192, 255, 0] },
  "trans green": { ldraw: 34, bricklink: 20, rgb: [35, 120, 65] },
  "trans dark blue": { ldraw: 33, bricklink: 14, rgb: [0, 32, 160] },
  "trans purple": { ldraw: 52, bricklink: 51, rgb: [165, 165, 203] },
  "trans dark pink": { ldraw: 37, bricklink: 50, rgb: [223, 102, 149] },
  // skin and hair tones for custom figures (LDConfig.ldr values)
  "medium nougat": { ldraw: 84, bricklink: 150, rgb: [170, 125, 85] },
  "medium brown": { ldraw: 86, bricklink: 91, rgb: [123, 93, 65] },
  "bright light yellow": { ldraw: 226, bricklink: 103, rgb: [255, 236, 108] },
} as const satisfies Record<string, { ldraw: number; bricklink: number; rgb: readonly [number, number, number] }>;

export const COLOR_NAMES = Object.keys(COLORS) as ColorName[];

export function isColor(c: string): c is ColorName {
  return c in COLORS;
}

export function rgbOf(c: string): [number, number, number] {
  const col = (COLORS as Record<string, { rgb: readonly number[] }>)[c];
  return col ? [col.rgb[0], col.rgb[1], col.rgb[2]] : [128, 128, 128];
}

export const isTrans = (c: string) => c.startsWith("trans");

export function hexOf(c: string): string {
  return "#" + rgbOf(c).map((v) => v.toString(16).padStart(2, "0")).join("");
}

export type PartKind = "brick" | "slope" | "curve" | "ridge" | "baseplate";

export interface PartDef {
  part: string; // LDraw / BrickLink design id
  name: string;
  kind: PartKind;
  w: number; // studs (short side for bricks)
  l: number; // studs (long side)
}

/** Bricks keyed by "short x long". */
export const BRICKS: Record<string, PartDef> = {
  "2x8": { part: "3007", name: "Brick 2 x 8", kind: "brick", w: 2, l: 8 },
  "2x6": { part: "2456", name: "Brick 2 x 6", kind: "brick", w: 2, l: 6 },
  "2x4": { part: "3001", name: "Brick 2 x 4", kind: "brick", w: 2, l: 4 },
  "2x3": { part: "3002", name: "Brick 2 x 3", kind: "brick", w: 2, l: 3 },
  "2x2": { part: "3003", name: "Brick 2 x 2", kind: "brick", w: 2, l: 2 },
  "1x8": { part: "3008", name: "Brick 1 x 8", kind: "brick", w: 1, l: 8 },
  "1x6": { part: "3009", name: "Brick 1 x 6", kind: "brick", w: 1, l: 6 },
  "1x4": { part: "3010", name: "Brick 1 x 4", kind: "brick", w: 1, l: 4 },
  "1x3": { part: "3622", name: "Brick 1 x 3", kind: "brick", w: 1, l: 3 },
  "1x2": { part: "3004", name: "Brick 1 x 2", kind: "brick", w: 1, l: 2 },
  "1x1": { part: "3005", name: "Brick 1 x 1", kind: "brick", w: 1, l: 1 },
};

/** Brick sizes tried by the merger, biggest first. [short, long] */
export const BRICK_SIZES: [number, number][] = Object.values(BRICKS)
  .map((b) => [b.w, b.l] as [number, number])
  .sort((a, b) => b[0] * b[1] - a[0] * a[1] || b[0] - a[0]);

/** Transparent bricks: only these shapes are made in trans colours (no 2-wide trans bricks). */
export const TRANS_BRICKS: Record<string, PartDef> = {
  "1x1": { part: "3005", name: "Brick 1 x 1", kind: "brick", w: 1, l: 1 },
  "1x2": { part: "3065", name: "Brick 1 x 2 without Bottom Tube", kind: "brick", w: 1, l: 2 },
  "1x4": { part: "3066", name: "Brick 1 x 4 without Bottom Tubes", kind: "brick", w: 1, l: 4 },
};

export const SLOPE45: Record<number, PartDef> = {
  1: { part: "3040", name: "Slope 45 2 x 1", kind: "slope", w: 1, l: 2 },
  2: { part: "3039", name: "Slope 45 2 x 2", kind: "slope", w: 2, l: 2 },
  3: { part: "3038", name: "Slope 45 2 x 3", kind: "slope", w: 3, l: 2 },
  4: { part: "3037", name: "Slope 45 2 x 4", kind: "slope", w: 4, l: 2 },
};

export const RIDGE: Record<number, PartDef> = {
  1: { part: "3044", name: "Slope 45 2 x 1 Double", kind: "ridge", w: 1, l: 2 },
  2: { part: "3043", name: "Slope 45 2 x 2 Double", kind: "ridge", w: 2, l: 2 },
};

export const CURVE: Record<number, PartDef> = {
  4: { part: "93606", name: "Slope Curved 4 x 2", kind: "curve", w: 2, l: 4 },
  2: { part: "30165", name: "Slope Curved 2 x 2 with Lip", kind: "curve", w: 2, l: 2 },
};

export const BASEPLATES: Record<number, PartDef> = {
  16: { part: "91405", name: "Plate 16 x 16", kind: "baseplate", w: 16, l: 16 },
  32: { part: "3811", name: "Baseplate 32 x 32", kind: "baseplate", w: 32, l: 32 },
};

/** Every part the engine can emit, for seeding parts_catalog. */
export const ALL_PARTS: PartDef[] = [
  ...Object.values(BRICKS),
  ...Object.values(TRANS_BRICKS).filter((p) => p.part !== "3005"),
  ...Object.values(SLOPE45),
  ...Object.values(RIDGE),
  ...Object.values(CURVE),
  ...Object.values(BASEPLATES),
];

export const PART_BY_ID: Record<string, PartDef> = Object.fromEntries(ALL_PARTS.map((p) => [p.part, p]));

// ---------------------------------------------------------------------------------------------
// Which colours each part is really made in.
// Rebrickable and BrickLink (the sources for part-in-colour data) could not be reached from the
// build machine, so these sets are a cautious, hand-made list: the engine only uses a big brick
// in a colour that the big brick is widely made in, and falls back to smaller bricks (or the
// nearest common colour) otherwise. Check a few unusual combinations on BrickLink before the
// first real orders.
// ---------------------------------------------------------------------------------------------

/** Colours every basic brick (1x1 to 2x4), plate, tile and small slope is made in. */
export const CORE_COLORS: ColorName[] = [
  "white", "black", "light gray", "dark gray", "red", "dark red", "blue", "dark blue", "yellow", "orange",
  "bright green", "green", "dark green", "lime", "tan", "dark tan", "reddish brown", "dark brown",
  "medium azure", "medium blue", "dark azure", "dark orange", "sand green", "olive green", "bright pink",
  "nougat", "light nougat", "dark purple", "medium lavender",
];
/** Colours the long bricks (2x6, 2x8, 1x6, 1x8) and the big slopes are reliably made in. */
export const LONG_COLORS: ColorName[] = [
  "white", "black", "light gray", "dark gray", "red", "dark red", "blue", "dark blue", "yellow", "orange",
  "bright green", "green", "dark green", "lime", "tan", "dark tan", "reddish brown", "medium azure", "dark orange",
];
/** Metallic colours: small parts only (1x1 and 1x2 bricks, round bricks, plates, tiles, minifigure parts). */
export const SMALL_ONLY_COLORS: ColorName[] = ["pearl gold", "flat silver"];

const LONG = new Set(["2x6", "2x8", "1x6", "1x8"]);
const SMALL = new Set(["1x1", "1x2"]);

/** Can a plain brick of this size be bought in this colour? */
export function brickAvailable(size: string, color: string): boolean {
  if (isTrans(color)) return size in TRANS_BRICKS;
  if (SMALL_ONLY_COLORS.includes(color as ColorName)) return SMALL.has(size);
  if (LONG.has(size)) return LONG_COLORS.includes(color as ColorName);
  return CORE_COLORS.includes(color as ColorName);
}

/** Is a slope / curve / ridge part made in this colour? (45 degree 2x4 and curves follow the long list.) */
export function slopeAvailable(part: string, color: string): boolean {
  if (isTrans(color)) return part === "3040" || part === "3039"; // trans slopes exist in the two small sizes only
  if (SMALL_ONLY_COLORS.includes(color as ColorName)) return false;
  if (part === "3037" || part === "93606" || part === "30165") return LONG_COLORS.includes(color as ColorName);
  return CORE_COLORS.includes(color as ColorName);
}

/** Nearest colour (by eye) from a list. */
export function nearestColor(color: string, among: readonly string[]): string {
  const [r, g, b] = rgbOf(color);
  let best = among[0], bd = Infinity;
  for (const c of among) {
    const [r2, g2, b2] = rgbOf(c);
    const d = 2 * (r - r2) ** 2 + 4 * (g - g2) ** 2 + 3 * (b - b2) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** A colour plain bricks can be built in (trans and metallic cells keep their colour; they use small parts). */
export function buildableBrickColor(color: string): string {
  if (isColor(color) && (isTrans(color) || CORE_COLORS.includes(color) || SMALL_ONLY_COLORS.includes(color))) return color;
  return nearestColor(color, CORE_COLORS);
}

export function buildableSlopeColor(part: string, color: string): string {
  if (slopeAvailable(part, color)) return color;
  return nearestColor(color, part === "3037" || part === "93606" || part === "30165" ? LONG_COLORS : CORE_COLORS);
}
