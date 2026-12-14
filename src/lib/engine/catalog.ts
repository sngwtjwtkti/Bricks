/**
 * Parts and colours the design engine may use.
 * Colour ids: LDraw colour code + BrickLink colour id. RGB is for renders.
 * Mirrors the launch catalog in the technical design (parts_catalog / colors tables are seeded from this file).
 */

export type ColorName = keyof typeof COLORS;

export const COLORS = {
  red: { ldraw: 4, bricklink: 5, rgb: [201, 26, 9] },
  "dark red": { ldraw: 320, bricklink: 59, rgb: [114, 14, 15] },
  orange: { ldraw: 25, bricklink: 4, rgb: [254, 138, 24] },
  yellow: { ldraw: 14, bricklink: 3, rgb: [242, 205, 55] },
  tan: { ldraw: 19, bricklink: 2, rgb: [228, 205, 158] },
  "dark tan": { ldraw: 28, bricklink: 69, rgb: [149, 138, 115] },
  "reddish brown": { ldraw: 70, bricklink: 88, rgb: [95, 49, 9] },
  lime: { ldraw: 27, bricklink: 34, rgb: [187, 233, 11] },
  "bright green": { ldraw: 10, bricklink: 36, rgb: [75, 159, 74] },
  green: { ldraw: 2, bricklink: 6, rgb: [35, 120, 65] },
  "trans light blue": { ldraw: 43, bricklink: 15, rgb: [150, 215, 230] },
  "medium azure": { ldraw: 322, bricklink: 156, rgb: [54, 174, 191] },
  blue: { ldraw: 1, bricklink: 7, rgb: [0, 85, 191] },
  "dark blue": { ldraw: 272, bricklink: 63, rgb: [10, 52, 99] },
  "bright pink": { ldraw: 29, bricklink: 104, rgb: [228, 173, 200] },
  white: { ldraw: 15, bricklink: 1, rgb: [242, 242, 240] },
  "light gray": { ldraw: 71, bricklink: 86, rgb: [160, 165, 169] },
  "dark gray": { ldraw: 72, bricklink: 85, rgb: [108, 110, 104] },
  black: { ldraw: 0, bricklink: 11, rgb: [40, 40, 40] },
  "dark purple": { ldraw: 85, bricklink: 89, rgb: [63, 54, 145] },
  "medium lavender": { ldraw: 324, bricklink: 157, rgb: [160, 110, 185] },
  "dark azure": { ldraw: 321, bricklink: 153, rgb: [7, 139, 201] },
  "medium blue": { ldraw: 73, bricklink: 42, rgb: [90, 147, 219] },
  "dark green": { ldraw: 288, bricklink: 80, rgb: [24, 70, 50] },
  "sand green": { ldraw: 378, bricklink: 48, rgb: [160, 188, 172] },
  "olive green": { ldraw: 330, bricklink: 155, rgb: [155, 154, 90] },
  "dark orange": { ldraw: 484, bricklink: 68, rgb: [169, 85, 0] },
  "dark brown": { ldraw: 308, bricklink: 120, rgb: [53, 33, 0] },
  nougat: { ldraw: 92, bricklink: 28, rgb: [208, 145, 104] },
  "light nougat": { ldraw: 78, bricklink: 90, rgb: [246, 215, 179] },
  "pearl gold": { ldraw: 297, bricklink: 115, rgb: [170, 127, 46] },
  "flat silver": { ldraw: 179, bricklink: 95, rgb: [137, 135, 136] },
  "trans clear": { ldraw: 47, bricklink: 12, rgb: [235, 245, 250] },
  "trans red": { ldraw: 36, bricklink: 17, rgb: [230, 30, 20] },
  "trans orange": { ldraw: 57, bricklink: 98, rgb: [250, 140, 20] },
  "trans yellow": { ldraw: 46, bricklink: 19, rgb: [245, 220, 40] },
  "trans neon green": { ldraw: 42, bricklink: 16, rgb: [190, 255, 0] },
  "trans green": { ldraw: 34, bricklink: 20, rgb: [40, 160, 70] },
  "trans dark blue": { ldraw: 33, bricklink: 14, rgb: [30, 80, 220] },
  "trans purple": { ldraw: 52, bricklink: 51, rgb: [150, 70, 230] },
  "trans dark pink": { ldraw: 37, bricklink: 50, rgb: [230, 60, 160] },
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
  ...Object.values(SLOPE45),
  ...Object.values(RIDGE),
  ...Object.values(CURVE),
  ...Object.values(BASEPLATES),
];

export const PART_BY_ID: Record<string, PartDef> = Object.fromEntries(ALL_PARTS.map((p) => [p.part, p]));
