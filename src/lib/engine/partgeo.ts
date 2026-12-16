/**
 * Real part shapes (baked from the official LDraw library by scripts/bake-parts.mts) and how to draw
 * them into a MeshBuilder. The 3D view fetches the files it needs from /parts/<file>.json; the server
 * (booklet, previews, scripts) loads them from disk with partgeo-node.ts. A part whose shape isn't
 * loaded falls back to the simple drawn shape, so nothing ever goes missing.
 *
 * LDraw units: 20 per stud across, 24 per brick, 8 per plate, -y is up. World = (x, -y, -z) / 20 (a half turn
 * about x, so left and right parts stay left and right): LDraw -z is the world's +z (the grid's +y, the front).
 */
import { COLORS } from "./catalog";
import { ldrawFile } from "./parts";
import INDEX from "./part-index.json";

export interface PartGeo {
  title: string;
  /** min x,y,z, max x,y,z in LDU (LDraw axes). */
  bbox: number[];
  pos: Float32Array;
  /** Per triangle: -1 = the part's own colour, else an LDraw colour code. */
  col: Int16Array;
}

const cache = new Map<string, PartGeo>();
const known = INDEX as Record<string, { title: string; bbox: number[]; tris: number }>;

/** LDraw file for a part id, if its real shape was baked. */
export function geoFile(part: string): string | null {
  const f = ldrawFile(part);
  return known[f] ? f : known[part] ? part : null;
}
export const hasGeo = (part: string) => geoFile(part) !== null;
export const bakedBbox = (part: string) => {
  const f = geoFile(part);
  return f ? known[f].bbox : null;
};

function b64(s: string): Uint8Array {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(s, "base64"));
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Register a baked file's text (the JSON written by bake-parts). */
export function addGeo(file: string, json: string) {
  const d = JSON.parse(json) as { title: string; bbox: number[]; pos: string; col: string };
  const p = b64(d.pos), c = b64(d.col);
  cache.set(file, { title: d.title, bbox: d.bbox, pos: new Float32Array(p.buffer, p.byteOffset, p.byteLength / 4), col: new Int16Array(c.buffer, c.byteOffset, c.byteLength / 2) });
}
export const getGeo = (file: string) => cache.get(file);
export const geoLoaded = (file: string) => cache.has(file);

/** Load the given files with a fetcher (browser: fetch from /parts). Missing files are skipped. */
export async function loadGeos(files: Iterable<string>, fetchText: (file: string) => Promise<string | null>) {
  const need = [...new Set(files)].filter((f) => known[f] && !cache.has(f));
  await Promise.all(need.map(async (f) => {
    const t = await fetchText(f).catch(() => null);
    if (t) try { addGeo(f, t); } catch { /* bad file: keep the drawn fallback */ }
  }));
}

const BY_LDRAW = new Map<number, string>(Object.entries(COLORS).map(([n, c]) => [c.ldraw, n]));
/** A few LDraw colours that appear on printed and fixed-colour sub-parts but aren't in our palette. */
const EXTRA_CODES: Record<number, string> = { 7: "light gray", 8: "dark gray", 6: "reddish brown", 334: "pearl gold", 383: "flat silver", 13: "bright pink", 5: "dark red", 3: "dark azure", 11: "medium azure", 22: "dark purple", 26: "dark red", 191: "orange", 226: "yellow", 18: "light nougat", 31: "medium lavender", 69: "dark tan", 84: "nougat", 85: "dark purple", 89: "dark blue", 151: "white", 135: "light gray", 503: "light gray", 40: "trans clear", 41: "trans light blue", 44: "trans purple", 45: "trans dark pink" };
export function colorOfCode(code: number, own: string): string {
  if (code < 0) return own;
  return BY_LDRAW.get(code) ?? EXTRA_CODES[code] ?? own;
}

/** Shrink each part a hair about its centre so neighbouring parts show a seam, like a photo of a real model. */
const SHRINK = 0.35; // LDU taken off each side

/**
 * Triangles of a real part in world units (studs, y up), through a full LDraw placement:
 * `rot` is the LDraw 3x3 rotation (row-major), `at` the LDraw position of the part's origin.
 */
export function emitPart(
  file: string,
  color: string,
  rot: number[],
  at: [number, number, number],
  tri: (color: string, a: [number, number, number], b: [number, number, number], c: [number, number, number]) => void,
) {
  const g = cache.get(file);
  if (!g) return false;
  const [x0, y0, z0, x1, y1, z1] = g.bbox;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  const kx = Math.max(0, 1 - (2 * SHRINK) / Math.max(1, x1 - x0)), ky = Math.max(0, 1 - (2 * SHRINK) / Math.max(1, y1 - y0)), kz = Math.max(0, 1 - (2 * SHRINK) / Math.max(1, z1 - z0));
  const P = g.pos;
  const w = (i: number): [number, number, number] => {
    const x = cx + (P[i] - cx) * kx, y = cy + (P[i + 1] - cy) * ky, z = cz + (P[i + 2] - cz) * kz;
    const X = rot[0] * x + rot[1] * y + rot[2] * z + at[0];
    const Y = rot[3] * x + rot[4] * y + rot[5] * z + at[1];
    const Z = rot[6] * x + rot[7] * y + rot[8] * z + at[2];
    return [X / 20, -Y / 20, -Z / 20];
  };
  for (let t = 0; t < g.col.length; t++) tri(colorOfCode(g.col[t], color), w(t * 9), w(t * 9 + 3), w(t * 9 + 6));
  return true;
}

/** Quarter turns about the vertical axis as an LDraw rotation (0 = as modelled). */
export const RY_LD = [
  [1, 0, 0, 0, 1, 0, 0, 0, 1],
  [0, 0, 1, 0, 1, 0, -1, 0, 0],
  [-1, 0, 0, 0, 1, 0, 0, 0, -1],
  [0, 0, -1, 0, 1, 0, 1, 0, 0],
];

/**
 * Where to put a part so its footprint fills [fx0, fx0+fw] x [fz0, fz0+fd] (studs) with its bottom at
 * `bottom` (LDU, LDraw y, so negative is up): rotate, then line up the rotated bounding box.
 */
export function placeInBox(file: string, rot: number[], fx0: number, fz0: number, fw: number, fd: number, bottom: number): [number, number, number] | null {
  const bb = known[file]?.bbox;
  if (!bb) return null;
  const corners: number[][] = [];
  for (const x of [bb[0], bb[3]]) for (const y of [bb[1], bb[4]]) for (const z of [bb[2], bb[5]]) corners.push([rot[0] * x + rot[1] * y + rot[2] * z, rot[3] * x + rot[4] * y + rot[5] * z, rot[6] * x + rot[7] * y + rot[8] * z]);
  const mnx = Math.min(...corners.map((c) => c[0])), mxx = Math.max(...corners.map((c) => c[0]));
  const mnz = Math.min(...corners.map((c) => c[2])), mxz = Math.max(...corners.map((c) => c[2]));
  const mxy = Math.max(...corners.map((c) => c[1]));
  return [(fx0 + fw / 2) * 20 - (mnx + mxx) / 2, bottom - mxy, -(fz0 + fd / 2) * 20 - (mnz + mxz) / 2];
}

/**
 * The LDraw turn for a brick-built element. Bricks run along x when wider in x. Slopes, curves and
 * ridges are turned so their low edge faces the element's `dir` (an unturned LDraw slope faces -z, the front).
 */
export const DIR_TURN: Record<string, number> = { "+y": 0, "+x": 3, "-y": 2, "-x": 1 };
export function elementRot(e: { kind: string; w: number; d: number; dir: string | null }): number[] {
  if (e.kind === "brick" || e.kind === "baseplate") return RY_LD[e.w >= e.d ? 0 : 1];
  if (e.kind === "ridge") return RY_LD[e.dir === "+y" || e.dir === "-y" ? 0 : 1];
  return RY_LD[DIR_TURN[e.dir ?? "-y"] ?? 0];
}
