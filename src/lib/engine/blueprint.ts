/**
 * A blueprint is the design language between the AI planner and the brick builder:
 * a short list of shape operations on a stud grid. The builder turns it into real parts.
 * Grid: x, y in studs (0 at the min corner), z in brick layers (0 = ground).
 */
import { z } from "zod";
import { COLOR_NAMES } from "./catalog";
import { Design, type Dir } from "./design";
import { footprint } from "./extras";
import { applySceneOp, SCENE_OP_SCHEMAS, type SceneOp } from "./scene";
import { applyMoreOp, MORE_OP_SCHEMAS, MORE_OPS, type MoreOp } from "./scene-more";

const color = z.enum(COLOR_NAMES as [string, ...string[]]);
const int = z.number().int();
const dir = z.enum(["+x", "-x", "+y", "-y"]);

const SHAPE_OPS = [
  z.object({ op: z.literal("box"), x0: int, x1: int, y0: int, y1: int, z0: int, z1: int, color }),
  z.object({ op: z.literal("ellipsoid"), cx: z.number(), cy: z.number(), cz: z.number(), rx: z.number(), ry: z.number(), rz: z.number(), color }),
  z.object({ op: z.literal("cylinder"), cx: z.number(), cy: z.number(), r: z.number(), z0: int, z1: int, color }),
  z.object({ op: z.literal("cone"), cx: z.number(), cy: z.number(), r0: z.number(), r1: z.number(), z0: int, z1: int, color }),
  z.object({ op: z.literal("hcylinder"), axis: z.enum(["x", "y"]), c: z.number(), cz: z.number(), r: z.number(), a0: int, a1: int, color }),
  z.object({ op: z.literal("remove"), x0: int, x1: int, y0: int, y1: int, z0: int, z1: int }),
  z.object({ op: z.literal("paint"), x0: int, x1: int, y0: int, y1: int, z0: int, z1: int, color }),
  z.object({ op: z.literal("slope"), x: int, y: int, z: int, width: int, dir, color }),
  z.object({ op: z.literal("curve"), x: int, y: int, z: int, width: int, dir, length: z.union([z.literal(2), z.literal(4)]), color }),
  z.object({ op: z.literal("ridge"), x: int, y: int, z: int, width: int, axis: z.enum(["x", "y"]), color }),
  z.object({ op: z.literal("smooth"), colors: z.array(color), curved: z.boolean(), minZ: int }),
  z.object({ op: z.literal("hollow"), wall: int.min(1).max(4), minZ: int }),
] as const;

/** Shape ops (voxels and slopes) plus scene builders (houses, towers, dragons, minifigures, props). */
export const OpSchema = z.discriminatedUnion("op", [...SHAPE_OPS, ...SCENE_OP_SCHEMAS, ...MORE_OP_SCHEMAS]);

export const BlueprintSchema = z.object({
  title: z.string().min(1).max(80),
  summary: z.string().max(400),
  baseplate: z.object({ size: z.union([z.literal(16), z.literal(32)]), color }).nullable(),
  ops: z.array(OpSchema).min(1).max(400),
});

export type Op = z.infer<typeof OpSchema>;
export type Blueprint = z.infer<typeof BlueprintSchema>;

/** Size tiers: piece budget and build volume. */
export const TIERS = {
  small: { label: "Small", maxPieces: 150, maxX: 16, maxY: 16, maxZ: 12 },
  medium: { label: "Medium", maxPieces: 300, maxX: 24, maxY: 24, maxZ: 16 },
  large: { label: "Large", maxPieces: 600, maxX: 32, maxY: 32, maxZ: 24 },
} as const;
export type Tier = keyof typeof TIERS;
export const TIER_NAMES = Object.keys(TIERS) as Tier[];

const LAYER = 1.2; // a brick layer is 1.2 studs tall

/** Run the blueprint ops on a fresh Design. Cells outside the tier's volume are clipped. */
export function applyBlueprint(bp: Blueprint, tier: Tier): Design {
  const lim = TIERS[tier];
  // A scene on a baseplate may use the whole plate (a medium kit can ship on a 32-stud plate);
  // the piece budget still keeps it to the tier. Small kits stay on a 16-stud plate.
  const plate = bp.baseplate ? (tier === "small" ? Math.min(16, bp.baseplate.size) : bp.baseplate.size) : 0;
  const maxX = plate || lim.maxX;
  const maxY = plate || lim.maxY;
  const inside = (x: number, y: number, zz: number) => x >= 0 && y >= 0 && zz >= 0 && x < maxX && y < maxY && zz < lim.maxZ;
  const d = new Design();
  d.maxZ = lim.maxZ;
  const set = (x: number, y: number, zz: number, c: string) => {
    if (inside(x, y, zz)) d.set(x, y, zz, c);
  };
  const clampI = (v: number, hi: number) => Math.max(0, Math.min(hi - 1, Math.round(v)));
  const counter = { n: 1 };

  for (const op of bp.ops) {
    switch (op.op) {
      case "box":
        for (let x = Math.min(op.x0, op.x1); x <= Math.max(op.x0, op.x1); x++)
          for (let y = Math.min(op.y0, op.y1); y <= Math.max(op.y0, op.y1); y++)
            for (let zz = Math.min(op.z0, op.z1); zz <= Math.max(op.z0, op.z1); zz++) set(x, y, zz, op.color);
        break;
      case "ellipsoid": {
        const { cx, cy, cz, rx, ry, rz } = op;
        if (rx <= 0 || ry <= 0 || rz <= 0) break;
        for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++)
          for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++)
            for (let zz = Math.floor(cz - rz) - 1; zz <= Math.ceil(cz + rz) + 1; zz++) {
              const v = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + ((zz + 0.5 - cz) / rz) ** 2;
              if (v <= 1) set(x, y, zz, op.color);
            }
        break;
      }
      case "cylinder":
      case "cone": {
        const z0 = Math.min(op.z0, op.z1), z1 = Math.max(op.z0, op.z1);
        for (let zz = z0; zz <= z1; zz++) {
          const r = op.op === "cylinder" ? op.r : op.r0 + (op.r1 - op.r0) * (z1 === z0 ? 0 : (zz - z0) / (z1 - z0));
          if (r <= 0) continue;
          for (let x = Math.floor(op.cx - r) - 1; x <= Math.ceil(op.cx + r) + 1; x++)
            for (let y = Math.floor(op.cy - r) - 1; y <= Math.ceil(op.cy + r) + 1; y++)
              if ((x + 0.5 - op.cx) ** 2 + (y + 0.5 - op.cy) ** 2 <= r * r + 0.15) set(x, y, zz, op.color);
        }
        break;
      }
      case "hcylinder": {
        const a0 = Math.min(op.a0, op.a1), a1 = Math.max(op.a0, op.a1);
        const rz = op.r / LAYER;
        for (let a = a0; a <= a1; a++)
          for (let u = Math.floor(op.c - op.r) - 1; u <= Math.ceil(op.c + op.r) + 1; u++)
            for (let zz = Math.floor(op.cz - rz) - 1; zz <= Math.ceil(op.cz + rz) + 1; zz++)
              if ((u + 0.5 - op.c) ** 2 + ((zz + 0.5 - op.cz) * LAYER) ** 2 <= op.r * op.r + 0.15)
                if (op.axis === "x") set(a, u, zz, op.color);
                else set(u, a, zz, op.color);
        break;
      }
      case "remove":
        d.remove(op.x0, op.x1, op.y0, op.y1, op.z0, op.z1);
        break;
      case "paint":
        d.paint(op.x0, op.x1, op.y0, op.y1, op.z0, op.z1, op.color);
        break;
      case "slope":
        if (op.width > 0 && inside(op.x, op.y, op.z)) d.slope(clampI(op.x, maxX), clampI(op.y, maxY), op.z, Math.min(op.width, 32), op.dir as Dir, op.color);
        break;
      case "curve":
        if (op.width > 0 && inside(op.x, op.y, op.z)) d.curve(clampI(op.x, maxX), clampI(op.y, maxY), op.z, Math.min(op.width, 32), op.dir as Dir, op.color, op.length);
        break;
      case "ridge":
        if (op.width > 0 && inside(op.x, op.y, op.z)) d.ridge(clampI(op.x, maxX), clampI(op.y, maxY), op.z, Math.min(op.width, 32), op.axis, op.color);
        break;
      case "smooth":
        d.smooth(op.colors.length ? op.colors : null, op.curved, Math.max(0, op.minZ));
        break;
      case "hollow": {
        // keep a shell `wall` studs thick in every direction (diagonals too, so the shell stays
        // in one piece): drop cells whose whole surrounding cube that far out is filled
        const w = Math.max(1, Math.min(4, op.wall));
        const drop: string[] = [];
        for (const k of d.cells.keys()) {
          const [x, y, zz] = k.split(",").map(Number);
          if (zz < op.minZ) continue;
          let inner = true;
          for (let dx = -w; dx <= w && inner; dx++)
            for (let dy = -w; dy <= w && inner; dy++)
              for (let dz = -w; dz <= w; dz++)
                if (!d.cells.has(`${x + dx},${y + dy},${zz + dz}`)) { inner = false; break; }
          if (inner) drop.push(k);
        }
        for (const k of drop) d.cells.delete(k);
        break;
      }
      default:
        if ((MORE_OPS as readonly string[]).includes(op.op)) {
          let mo = op as MoreOp;
          // a big animal that would not fit under the tier's height is built at normal size instead
          if (mo.op === "animal" && (mo.scale ?? 1) > 1) {
            const probe = new Design();
            applyMoreOp(probe, mo, { n: 1 });
            const top = Math.max(0, ...[...probe.cells.keys()].map((k) => Number(k.split(",")[2])), ...probe.elements.map((e) => e.z));
            if (top >= lim.maxZ) mo = { ...mo, scale: 1 };
          }
          applyMoreOp(d, mo, counter);
        }
        else applySceneOp(d, op as SceneOp, counter);
    }
  }
  // Scene builders write cells directly: clip everything to the build volume.
  for (const k of [...d.cells.keys()]) {
    const [x, y, zz] = k.split(",").map(Number);
    if (!inside(x, y, zz)) d.cells.delete(k);
  }
  d.extras = d.extras.filter((e) => {
    const [w, dd] = footprint(e);
    return e.x >= 0 && e.y >= 0 && e.x + w <= maxX && e.y + dd <= maxY;
  });
  // Drop sloped elements that ended up outside the volume (e.g. a slope placed at the edge).
  const keep = d.elements.filter((e) => inside(e.x, e.y, e.z) && inside(e.x + e.w - 1, e.y + e.d - 1, e.z));
  if (keep.length !== d.elements.length) {
    const idx = new Map(keep.map((e, i) => [e, i]));
    const old = d.elements;
    d.elements = keep;
    for (const [k, v] of [...d.ecells]) {
      const ni = idx.get(old[v.i]);
      if (ni === undefined) d.ecells.delete(k);
      else d.ecells.set(k, { i: ni, info: v.info });
    }
  }
  return d;
}

/** Bounding box of a blueprint after applying it, in studs/layers. */
export function blueprintBounds(d: Design) {
  let maxX = 0, maxY = 0, maxZ = 0;
  for (const k of d.cells.keys()) {
    const [x, y, z] = k.split(",").map(Number);
    maxX = Math.max(maxX, x + 1); maxY = Math.max(maxY, y + 1); maxZ = Math.max(maxZ, z + 1);
  }
  for (const e of d.elements) {
    maxX = Math.max(maxX, e.x + e.w); maxY = Math.max(maxY, e.y + e.d); maxZ = Math.max(maxZ, e.z + 1);
  }
  return { maxX, maxY, maxZ };
}
