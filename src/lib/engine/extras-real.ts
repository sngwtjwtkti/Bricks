/**
 * Placed parts drawn from their real part shapes (when loaded): minifigures from real heads, torsos,
 * arms, hands, legs and hair; plates, tiles, round plates, slopes, plants, rocks and trees from the
 * parts in their parts list. Returns false when a shape isn't loaded, so the caller draws the simple
 * fallback shape instead.
 */
import type { MeshBuilder } from "./mesh";
import { extraMatrix, extraParts, footprint, PLATE_PART_ID, TILE_PART_ID, type Extra } from "./extras";
import { figParts, mulM } from "./figgeo";
import { DIR_TURN, emitPart, geoFile, geoLoaded, RY_LD } from "./partgeo";
import INDEX from "./part-index.json";

const idx = INDEX as Record<string, { bbox: number[] }>;
type M = number[];
const T = (x: number, y: number, z: number): M => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const R = (r: number[]): M => [...r, 0, 0, 0];
/** Extra quarter turn (0 faces +y, the viewer) -> LDraw turn for parts that face -z when unturned. */
const FACE = [0, 3, 2, 1];
const DIRS = ["+y", "+x", "-y", "-x"];

interface Put { part: string; color: string; m: M }

function ready(puts: Put[]) {
  return puts.every((p) => { const f = geoFile(p.part); return f && geoLoaded(f); });
}

/** A part centred on (cx, cz) studs (its LDraw origin, or its box when `box`), bottom at `bottom` LDU, turned by `rot`. */
function centred(part: string, rot: number[], cx: number, cz: number, bottom: number, box: boolean): M | null {
  const f = geoFile(part);
  const bb = f ? idx[f]?.bbox : null;
  if (!bb) return null;
  let ox = 0, oz = 0, my = -Infinity;
  const pts: number[][] = [];
  for (const x of [bb[0], bb[3]]) for (const y of [bb[1], bb[4]]) for (const z of [bb[2], bb[5]]) pts.push([rot[0] * x + rot[1] * y + rot[2] * z, rot[3] * x + rot[4] * y + rot[5] * z, rot[6] * x + rot[7] * y + rot[8] * z]);
  for (const p of pts) my = Math.max(my, p[1]);
  if (box) {
    ox = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2;
    oz = (Math.min(...pts.map((p) => p[2])) + Math.max(...pts.map((p) => p[2]))) / 2;
  }
  return [...rot, cx * 20 - ox, bottom - my, -cz * 20 - oz];
}

function puts(e: Extra): Put[] | null {
  const [W, D] = footprint(e);
  const cx = e.x + W / 2, cz = e.y + D / 2, bottom = -8 * e.z;
  const c = e.c ?? "";
  const along = RY_LD[W >= D ? 0 : 1];
  const slopeTurn = RY_LD[DIR_TURN[DIRS[((e.r % 4) + 4) % 4]] ?? 0];
  const one = (part: string, color: string, rot: number[], box: boolean, lift = 0): Put[] | null => {
    const m = centred(part, rot, cx, cz, bottom - lift, box);
    return m ? [{ part, color, m }] : null;
  };
  switch (e.t) {
    case "plate": return one(PLATE_PART_ID(e), c || "green", along, true);
    case "tile": return one(TILE_PART_ID(e), c || "white", along, true);
    case "path tile": return one("3068b", c || "light gray", RY_LD[0], true);
    case "dot": return one("98138", c || "white", RY_LD[0], true);
    case "round plate": return one("4073", c || "light gray", RY_LD[0], true);
    case "cheese": return one("54200", c || "dark gray", slopeTurn, true);
    case "cone": return one("4589", c || "white", RY_LD[0], true);
    case "part": {
      const pp = extraParts(e)[0];
      return pp ? one(pp.part, pp.color, RY_LD[FACE[((e.r % 4) + 4) % 4]], true) : null;
    }
    case "grass": return one("32607", c || "bright green", RY_LD[e.r % 4], false);
    case "flowers": {
      const a = one("32607", "bright green", RY_LD[(e.x + e.y) % 4], false), b = one("24866", c || "red", RY_LD[0], false, 8);
      return a && b ? [...a, ...b] : null;
    }
    case "rock": {
      const a = one("3003", c || "dark gray", RY_LD[0], true), b = one("3039", c || "dark gray", slopeTurn, true, 24);
      return a && b ? [...a, ...b] : null;
    }
    case "bush": return one("6064", c || "green", RY_LD[e.r % 4], false);
    case "pine tree": return one("3471", c || "green", RY_LD[0], false);
    case "round tree": {
      const trunk = one("3941", "reddish brown", RY_LD[0], true);
      const top = one("3470", c || "bright green", RY_LD[0], true, 24);
      return trunk && top ? [...trunk, ...top] : null;
    }
    case "minifig": {
      if (!e.fig) return null;
      const base = mulM(T(cx * 20, bottom, -cz * 20), R(RY_LD[FACE[((e.r % 4) + 4) % 4]]));
      return figParts(e.fig).map((p) => ({ part: p.part, color: p.color, m: mulM(base, p.m) }));
    }
    default:
      return null;
  }
}

/** Real parts of a placed part with their LDraw placements (for the .ldr file), or null if it has none. */
export function realExtraParts(e: Extra) {
  return puts(e);
}

export function drawRealExtra(mb: MeshBuilder, e: Extra): boolean {
  const ps = puts(e);
  if (!ps || !ready(ps)) return false;
  for (const p of ps) {
    const f = geoFile(p.part)!;
    emitPart(f, p.color, p.m.slice(0, 9), [p.m[9], p.m[10], p.m[11]], (col, a, b, c) => mb.tri(col, a, b, c));
  }
  // a cloth cape is drawn as a sheet behind the real figure
  if (e.t === "minifig" && e.fig?.cape) {
    const cape = e.fig.cape;
    mb.with(extraMatrix(e), () => {
      mb.quad(cape, [0.4, 2.95, 0.06], [1.6, 2.95, 0.06], [2.25, 0.5, -0.3], [-0.25, 0.5, -0.3]);
      mb.quad(cape, [0.4, 2.95, 0.02], [-0.25, 0.5, -0.34], [2.25, 0.5, -0.34], [1.6, 2.95, 0.02]);
    });
  }
  return true;
}
