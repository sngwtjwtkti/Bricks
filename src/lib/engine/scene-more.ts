/**
 * More scene builders: a football stadium, road vehicles with real wheel sets, aircraft, a rocket
 * on its launch pad, animals, roads, and a free-form voxel op for the AI planner.
 *
 * Real-life rules these follow:
 * - every brick sits on studs of the brick below or of an inserted part (wheel plate, windscreen);
 * - wheel sets (plate 2x2 with pins + rims + tyres) fill the bottom brick under a chassis, with
 *   wheel arches left open above the tyres so they turn freely;
 * - flat tiles (pitch lines, road markings) go straight on the baseplate and nothing stands on them;
 * - only parts from the checked parts list (see parts.ts) and colours they are made in.
 */
import { z } from "zod";
import { COLOR_NAMES } from "./catalog";
import type { Design, Dir } from "./design";
import { FigSchema, footprint, type Extra, type ExtraKind, type Fig } from "./extras";
import { Frame3, insertPart, opening, rOf, zone } from "./scene-kit";

const color = z.enum(COLOR_NAMES as [string, ...string[]]);
const int = z.number().int();
const facing = z.enum(["+x", "-x", "+y", "-y"]);
const g = z.string().max(24).optional();
const label = z.string().max(40).optional();

export const VEHICLE_KINDS = [
  "car", "sports car", "race car", "police car", "taxi", "jeep", "van", "ambulance", "ice cream van",
  "bus", "school bus", "truck", "fire truck", "garbage truck", "tractor",
] as const;
export const ANIMALS = ["dog", "cat", "horse", "cow", "pig", "sheep", "elephant", "lion", "bear", "giraffe", "dinosaur", "rabbit", "fox", "zebra"] as const;
export const AIRCRAFT = ["plane", "jet", "airliner", "helicopter"] as const;

export const MORE_OP_SCHEMAS = [
  z.object({
    op: z.literal("stadium"),
    size: z.union([z.literal(16), z.literal(32)]),
    sport: z.enum(["football", "basketball"]).optional(),
    teamA: color, teamB: color, stand: color.optional(), roof: color.optional(),
    players: z.number().int().min(0).max(11).optional(),
    covered: z.boolean().optional(),
    label, g,
  }),
  z.object({
    op: z.literal("vehicle"),
    kind: z.enum(VEHICLE_KINDS),
    x: int, y: int, facing,
    body: color.optional(), trim: color.optional(), rims: color.optional(), driver: FigSchema.optional(),
    label, g,
  }),
  z.object({
    op: z.literal("aircraft"),
    kind: z.enum(AIRCRAFT),
    x: int, y: int, facing,
    body: color.optional(), trim: color.optional(), label, g,
  }),
  z.object({
    op: z.literal("rocket"),
    cx: z.number(), cy: z.number(), height: z.number().int().min(8).max(22),
    body: color.optional(), trim: color.optional(), pad: z.boolean().optional(), label, g,
  }),
  z.object({
    op: z.literal("animal"),
    species: z.enum(ANIMALS),
    x: int, y: int, facing,
    color: color.optional(), color2: color.optional(), scale: z.union([z.literal(1), z.literal(2)]).optional(),
    label, g,
  }),
  z.object({
    op: z.literal("road"),
    x0: int, y0: int, x1: int, y1: int,
    lines: color.optional(), label, g,
  }),
  z.object({
    op: z.literal("voxels"),
    x: int, y: int, z: int,
    /** layers from the bottom up; each layer is rows (along y), each character one stud (along x); "." is empty */
    layers: z.array(z.array(z.string().max(32)).max(32)).max(24),
    key: z.record(z.string().length(1), color),
    label, g,
  }),
] as const;

type Op<K extends string> = Extract<z.infer<(typeof MORE_OP_SCHEMAS)[number]>, { op: K }>;
export type MoreOp = z.infer<(typeof MORE_OP_SCHEMAS)[number]>;
export const MORE_OPS = ["stadium", "vehicle", "aircraft", "rocket", "animal", "road", "voxels"] as const;

export function applyMoreOp(d: Design, op: MoreOp, counter: { n: number }) {
  const gid = (base: string) => op.g ?? `${base}${counter.n++}`;
  switch (op.op) {
    case "stadium": return stadium(d, op, gid("stadium"));
    case "vehicle": return vehicle(d, op, gid("vehicle"));
    case "aircraft": return aircraft(d, op, gid("aircraft"));
    case "rocket": return rocket(d, op, gid("rocket"));
    case "animal": return animal(d, op, gid("animal"));
    case "road": return road(d, op, gid("road"));
    case "voxels": return voxels(d, op, gid("model"));
  }
}

// ------------------------------------------------------------------------------------------
// small helpers
// ------------------------------------------------------------------------------------------

/** Lay a straight line of flat tiles from (x0, y0) along x or y, using the longest tiles that fit. */
export function tileLine(d: Design, x0: number, y0: number, len: number, alongX: boolean, c: string, g: string, skip?: (x: number, y: number) => boolean) {
  let pos = 0;
  while (pos < len) {
    // stop at skipped cells (goal posts, centre spot...)
    const at = (p: number): [number, number] => (alongX ? [x0 + p, y0] : [x0, y0 + p]);
    if (skip && skip(...at(pos))) { pos++; continue; }
    let run = 0;
    while (pos + run < len && !(skip && skip(...at(pos + run)))) run++;
    const n = [8, 6, 4, 3, 2, 1].find((l) => l <= run)!;
    const [x, y] = at(pos);
    d.extras.push({ t: "tile", n, x, y, z: -1, r: alongX ? 0 : 1, c, g });
    pos += n;
  }
}

function fig(torso: string, legs: string, extra: Partial<Fig> = {}): Fig {
  return { torso, legs, hat: "hair", hatColor: "reddish brown", ...extra };
}

// ------------------------------------------------------------------------------------------
// football stadium
// ------------------------------------------------------------------------------------------

/**
 * A football stadium on a green baseplate: the pitch marked out in white tiles, two goals, a stepped
 * stand with seats in the team colours along the back (and at both ends on the big plate), a roof on
 * pillars, floodlights, the two teams with their goalkeepers and a referee, and the ball.
 */
function stadium(d: Design, op: Op<"stadium">, g: string) {
  const S = op.size;
  const big = S >= 32;
  const A = op.teamA, B = op.teamB;
  const stand = op.stand ?? "light gray";
  const roofC = op.roof ?? "dark gray";
  const players = op.players ?? (big ? 5 : 2);
  const W = "white";

  // ---- the stands ----
  // back stand along y = 0.., rows step down towards the pitch; seats on each step
  const rows = big ? 4 : 2;
  const back = rows + 1; // depth incl. the back wall
  const wallH = rows + (big ? 2 : 1);
  const seat = (x: number) => (x < S / 2 ? A : B);
  for (let x = 0; x < S; x++) {
    for (let zz = 0; zz < wallH; zz++) d.set(x, 0, zz, zz === wallH - 1 ? roofC : stand);
    for (let r = 1; r <= rows; r++) {
      const h = rows - r + 1; // nearest the pitch is lowest
      for (let zz = 0; zz < h; zz++) d.set(x, r, zz, zz === h - 1 ? seat(x) : stand);
    }
  }
  // stairs: gaps in the seats every 8 studs (grey steps)
  for (let x = 7; x < S - 1; x += 8) for (let r = 1; r <= rows; r++) d.paint(x, x, r, r, 0, 20, stand);
  zone(d, `${g}-back`, "Main stand", 0, 0, S - 1, rows);

  // end stands behind each goal (big plate only)
  const endRows = big ? 3 : 0;
  if (endRows) {
    for (let y = back; y < S - 4; y++)
      for (let r = 0; r < endRows; r++) {
        const h = endRows - r; // x = 0 is the tallest (outer) row
        for (let zz = 0; zz < h; zz++) {
          d.set(r, y, zz, zz === h - 1 ? A : stand);
          d.set(S - 1 - r, y, zz, zz === h - 1 ? B : stand);
        }
      }
    // outer rows a step higher with a rail
    for (let y = back; y < S - 4; y++) {
      d.set(0, y, endRows, roofC);
      d.set(S - 1, y, endRows, roofC);
    }
    zone(d, `${g}-ends`, "End stands", 0, back, S - 1, S - 5);
  }

  // roof over the main stand: on the back wall and on pillars at the front row
  if (op.covered ?? big) {
    for (const px of [1, Math.floor(S / 3), Math.floor((2 * S) / 3), S - 2]) for (let zz = 1; zz < wallH; zz++) d.set(px, rows, zz, W);
    for (let x = 0; x < S; x++) for (let y = 0; y <= rows; y++) {
      d.set(x, y, wallH, roofC);
      if (y < rows) d.set(x, y, wallH + 1, roofC);
    }
    zone(d, `${g}-roof`, "Roof", 0, 0, S - 1, rows);
  }

  // ---- the pitch ----
  const px0 = endRows ? endRows + 1 : 1, px1 = S - 1 - (endRows ? endRows + 1 : 1);
  const py0 = back + 1, py1 = S - 2;
  const midY = Math.floor((py0 + py1) / 2);
  const goalW = big ? 6 : 6;
  const gy0 = midY - goalW / 2 + 1;
  const inGoal = (x: number, y: number) => (x === px0 || x === px1) && y >= gy0 && y < gy0 + goalW;
  const midX = Math.floor((px0 + px1) / 2);
  const pg = `${g}-pitch`;
  // touchlines and goal lines
  tileLine(d, px0, py0, px1 - px0 + 1, true, W, pg);
  tileLine(d, px0, py1, px1 - px0 + 1, true, W, pg);
  tileLine(d, px0, py0 + 1, py1 - py0 - 1, false, W, pg, inGoal);
  tileLine(d, px1, py0 + 1, py1 - py0 - 1, false, W, pg, inGoal);
  // halfway line with the centre spot
  tileLine(d, midX, py0 + 1, py1 - py0 - 1, false, W, pg, (x, y) => y === midY);
  d.extras.push({ t: "dot", x: midX, y: midY, z: -1, r: 0, c: W, g: pg });
  // centre circle
  if (big) {
    const R = 3.2;
    const seen = new Set<string>();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const cx = Math.round(midX + Math.cos(a) * R), cy = Math.round(midY + Math.sin(a) * R);
      const k = `${cx},${cy}`;
      if (seen.has(k) || cx === midX) continue;
      seen.add(k);
      d.extras.push({ t: "dot", x: cx, y: cy, z: -1, r: 0, c: W, g: pg });
    }
  }
  // penalty boxes
  const boxD = big ? 4 : 2, boxHalf = big ? 6 : 4;
  for (const [gx, dir] of [[px0, 1], [px1, -1]] as const) {
    const bx = gx + dir * boxD;
    tileLine(d, bx, midY - boxHalf + 1, 2 * boxHalf - 1, false, W, pg);
    const xa = Math.min(gx + dir, bx - dir), xb = Math.max(gx + dir, bx - dir);
    if (xb >= xa) {
      tileLine(d, xa, midY - boxHalf + 1, xb - xa + 1, true, W, pg);
      tileLine(d, xa, midY + boxHalf - 1, xb - xa + 1, true, W, pg);
    }
  }
  zone(d, pg, "Pitch markings", px0, py0, px1, py1);

  // goals on the goal lines, facing the pitch (posts on the line, net behind it)
  const gg = `${g}-goals`;
  d.extras.push({ t: "goal", x: px0 - 1, y: gy0, z: -1, r: 1, c: W, c2: W, g: gg });
  d.extras.push({ t: "goal", x: px1, y: gy0, z: -1, r: 3, c: W, c2: W, g: gg });
  zone(d, gg, "Goals", px0 - 1, gy0, px1 + 1, gy0 + goalW - 1);

  // corner flags
  for (const [cx, cy] of [[px0 - 1, py0], [px1 + 1, py0], [px0 - 1, py1 - 1], [px1 + 1, py1 - 1]]) d.extras.push({ t: "flag", x: cx, y: cy, z: -1, r: 0, c: "yellow", g: gg });

  // floodlights at the front corners (and on the main stand roof on the big plate)
  const lg = `${g}-lights`;
  if (big) {
    d.extras.push({ t: "floodlight", x: 0, y: S - 2, z: -1, r: 0, n: 7, c: "light gray", g: lg });
    d.extras.push({ t: "floodlight", x: S - 4, y: S - 2, z: -1, r: 0, n: 7, c: "light gray", g: lg });
    d.extras.push({ t: "floodlight", x: 0, y: 0, z: -1, r: 0, n: 3, c: "light gray", g: lg });
    d.extras.push({ t: "floodlight", x: S - 4, y: 0, z: -1, r: 0, n: 3, c: "light gray", g: lg });
  } else {
    d.extras.push({ t: "floodlight", x: 0, y: 0, z: -1, r: 0, n: 3, c: "light gray", g: lg });
    d.extras.push({ t: "floodlight", x: S - 4, y: 0, z: -1, r: 0, n: 3, c: "light gray", g: lg });
  }
  zone(d, lg, "Floodlights", 0, 0, S - 1, S - 1);

  // ---- the teams ----
  const tg = `${g}-teams`;
  const legsA = A === "white" ? "black" : "white", legsB = B === "black" ? "white" : "black";
  const hair = ["reddish brown", "black", "dark brown", "yellow", "dark orange", "black"];
  // studs already used by lines, dots, goals and flags: players stand on free studs only
  const taken = new Set<string>();
  const mark = (x: number, y: number, w: number, dd: number) => { for (let i = 0; i < w; i++) for (let j = 0; j < dd; j++) taken.add(`${x + i},${y + j}`); };
  for (const e of d.extras) { const [w, dd] = footprint(e); mark(e.x, e.y, w, dd); }
  const free = (x: number, y: number) => x > px0 && x < px1 && y > py0 && y + 1 < py1 && !taken.has(`${x},${y}`) && !taken.has(`${x},${y + 1}`);
  /** the nearest free stud pair to (x, y), searching outwards */
  const near = (x: number, y: number): [number, number] | null => {
    for (let r = 0; r <= 3; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (free(x + dx, y + dy)) return [x + dx, y + dy];
        }
    return null;
  };
  // a 4-4-2 shape: forwards first, so a few players still make a match
  const half = midX - px0;
  const lanes = (n: number) => Array.from({ length: n }, (_, i) => Math.round(py0 + 2 + ((i + 0.5) * (py1 - py0 - 4)) / n) - 1);
  const shape: [number, number][] = [
    ...lanes(2).map((y) => [0.82, y] as [number, number]),
    ...lanes(4).map((y) => [0.55, y] as [number, number]),
    ...lanes(4).map((y) => [0.28, y] as [number, number]),
  ];
  const n = Math.min(players, 10);
  shape.slice(0, n).forEach(([f, y], i) => {
    const a = near(Math.round(px0 + f * half), y);
    if (a) { mark(a[0], a[1], 1, 2); d.extras.push({ t: "minifig", x: a[0], y: a[1], z: -1, r: 1, fig: fig(A, legsA, { hatColor: hair[i % hair.length], pose: i === 0 ? "wave" : "stand" }), g: tg }); }
    const b = near(Math.round(px1 - f * half), y + (i % 2 ? 1 : -1));
    if (b) { mark(b[0], b[1], 1, 2); d.extras.push({ t: "minifig", x: b[0], y: b[1], z: -1, r: 3, fig: fig(B, legsB, { hatColor: hair[(i + 2) % hair.length] }), g: tg }); }
  });
  // goalkeepers in front of each goal, the referee and the ball
  const put = (x: number, y: number, r: number, fg: Fig) => {
    const a = near(x, y);
    if (a) { mark(a[0], a[1], 1, 2); d.extras.push({ t: "minifig", x: a[0], y: a[1], z: -1, r, fig: fg, g: tg }); }
  };
  if (players > 0) {
    put(px0 + 2, midY - 1, 1, fig("lime", "black", { hat: "cap", hatColor: "black" }));
    put(px1 - 2, midY - 1, 3, fig("orange", "black", { hatColor: "black" }));
  }
  if (big) put(midX + 2, py1 - 4, 2, fig("black", "black", { hatColor: "dark gray", pose: "wave" }));
  const bl = near(midX - 1, midY + 1);
  if (bl) d.extras.push({ t: "ball", x: bl[0], y: bl[1], z: -1, r: 0, c: W, g: tg });
  zone(d, tg, "Players", px0, py0, px1, py1);
}

// ------------------------------------------------------------------------------------------
// road vehicles
// ------------------------------------------------------------------------------------------

interface VSpec {
  L: number;
  body: string;
  trim: string;
  roof?: string;
  style: "car" | "open" | "low" | "box" | "cab" | "tractor";
  /** cabin start along the length (from the back) and the windscreen position (front of the cabin) */
  cab0: number;
  cab1: number;
  /** cabin height in layers above the body (2 = windscreen height) */
  ch: number;
  lights?: [string, string];
  bed?: "ladder" | "box" | "open" | "bin";
  sign?: string;
}

const VSPECS: Record<(typeof VEHICLE_KINDS)[number], VSpec> = {
  car: { L: 12, body: "blue", trim: "light gray", style: "car", cab0: 3, cab1: 8, ch: 2 },
  "sports car": { L: 12, body: "red", trim: "black", style: "low", cab0: 3, cab1: 7, ch: 2 },
  "race car": { L: 12, body: "blue", trim: "white", style: "low", cab0: 3, cab1: 7, ch: 2 },
  "police car": { L: 12, body: "white", trim: "black", roof: "white", style: "car", cab0: 3, cab1: 8, ch: 2, lights: ["trans dark blue", "trans red"] },
  taxi: { L: 12, body: "yellow", trim: "black", style: "car", cab0: 3, cab1: 8, ch: 2, sign: "white" },
  jeep: { L: 12, body: "olive green", trim: "dark gray", style: "open", cab0: 2, cab1: 8, ch: 2 },
  van: { L: 12, body: "white", trim: "medium azure", style: "box", cab0: 0, cab1: 9, ch: 3 },
  ambulance: { L: 12, body: "white", trim: "red", style: "box", cab0: 0, cab1: 9, ch: 3, lights: ["trans dark blue", "trans red"] },
  "ice cream van": { L: 12, body: "bright pink", trim: "white", style: "box", cab0: 0, cab1: 9, ch: 3 },
  bus: { L: 18, body: "red", trim: "white", style: "box", cab0: 0, cab1: 17, ch: 3 },
  "school bus": { L: 18, body: "yellow", trim: "black", style: "box", cab0: 0, cab1: 15, ch: 3 },
  truck: { L: 16, body: "blue", trim: "light gray", style: "cab", cab0: 11, cab1: 15, ch: 3, bed: "box" },
  "fire truck": { L: 16, body: "red", trim: "white", style: "cab", cab0: 11, cab1: 15, ch: 3, bed: "ladder", lights: ["trans red", "trans dark blue"] },
  "garbage truck": { L: 16, body: "green", trim: "light gray", style: "cab", cab0: 11, cab1: 15, ch: 3, bed: "bin" },
  tractor: { L: 10, body: "green", trim: "yellow", style: "tractor", cab0: 0, cab1: 4, ch: 3 },
};

/**
 * A 6-wide road vehicle in minifigure scale, facing `facing` (front = the way it drives).
 * Layer 0: wheel sets. Layer 1: chassis with wheel arches. Layer 2: body with lights. Then the cabin.
 */
function vehicle(d: Design, op: Op<"vehicle">, g: string) {
  const s = VSPECS[op.kind];
  const Wd = 6, L = s.L;
  const f = new Frame3(op.x, op.y, Wd, 0, L - 1, op.facing);
  const body = op.body ?? s.body, trim = op.trim ?? s.trim, roof = s.roof ?? body;
  const rims = op.rims ?? (op.kind === "tractor" ? "yellow" : "light gray");
  const put = (u: number, v: number, zz: number, c: string) => {
    const [x, y] = f.pt(u, v);
    d.set(x, y, zz, c);
  };
  const fill = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, c: string) => {
    for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) for (let zz = z0; zz <= z1; zz++) put(u, v, zz, c);
  };
  const at = (u0: number, u1: number, v0: number, v1: number) => {
    const [x0, , y0] = f.box(u0, u1, v0, v1);
    return [x0, y0] as const;
  };
  /** A roof two bricks thick: the two layers' bricks run crossways, so every brick is tied in. */
  const slab = (u0: number, u1: number, v0: number, v1: number, zz: number, c: string, c2 = c) => {
    fill(u0, u1, v0, v1, zz, zz, c);
    fill(u0, u1, v0, v1, zz + 1, zz + 1, c2);
  };
  const front = f.r, backR = (f.r + 2) % 4;
  const hoodLen = L - 1 - s.cab1;
  /** Bonnet from the windscreen to the front: flat, then a curved nose. */
  const bonnet = (zz: number, u0 = 0, u1 = Wd - 1, c = body) => {
    if (hoodLen <= 0) return;
    const cl = hoodLen >= 4 ? 4 : hoodLen >= 2 ? 2 : 0;
    if (hoodLen - cl > 0) fill(u0, u1, s.cab1 + 1, L - 1 - cl, zz, zz, c);
    if (cl) d.curve(...at(u0, u1, L - cl, L - 1), zz, u1 - u0 + 1, f.dir("+y"), c, cl as 2 | 4);
    else fill(u0, u1, L - 1, L - 1, zz, zz, c);
  };
  const ins = (t: ExtraKind, u0: number, u1: number, v0: number, v1: number, zz: number, h: number, r: number, extra: Partial<Extra> = {}) => {
    const [x, y] = at(u0, u1, v0, v1);
    insertPart(d, { t, x, y, z: 0, r, g, ...extra } as Extra, zz, h);
  };
  const place = (t: ExtraKind, u0: number, u1: number, v0: number, v1: number, zz: number, r: number, extra: Partial<Extra> = {}) => {
    const [x, y] = at(u0, u1, v0, v1);
    d.extras.push({ t, x, y, z: zz * 3, r, g, ...extra } as Extra);
  };

  // wheels: rear and front axle (a third for long vehicles)
  const axles = L >= 16 ? [2, L - 4, Math.floor(L / 2) - 2] : [2, L - 4];
  if (op.kind === "bus" || op.kind === "school bus") axles.splice(2, 1);
  for (const v of axles) ins("wheel", 2, 3, v, v + 1, 0, 1, front, { c: rims, c2: "black" });
  const arch = (v: number) => axles.some((a) => v === a || v === a + 1);

  // chassis with arches over the tyres
  for (let u = 0; u < Wd; u++)
    for (let v = 0; v < L; v++) {
      if (u !== 2 && u !== 3 && arch(v)) continue; // open wheel arches, so the tyres show from the side
      put(u, v, 1, v === 0 || v === L - 1 ? trim : body);
    }
  // body layer with lights front and back
  fill(0, Wd - 1, 0, L - 1, 2, 2, body);
  if (s.style !== "tractor") {
    for (const u of [0, Wd - 1]) {
      ins("headlight", u, u, L - 1, L - 1, 2, 1, front, { c: body, c2: "trans clear" });
      ins("headlight", u, u, 0, 0, 2, 1, backR, { c: body, c2: "trans red" });
    }
    fill(1, Wd - 2, L - 1, L - 1, 2, 2, trim); // grille / bumper
  }

  const cab0 = s.cab0, cab1 = s.cab1;
  const top = 3 + s.ch; // roof layer
  const seats = (v: number) => {
    place("seat", 1, 2, v, v + 1, 3, front, { c: "black" });
    if (s.style !== "tractor") place("seat", 3, 4, v, v + 1, 3, front, { c: "black" });
  };
  const windscreen = (v: number) => ins("windscreen", 1, 4, v - 1, v, 3, 2, front, { c: "trans clear" });
  const roofLights = (v: number) => {
    if (!s.lights) return;
    place("dot", 1, 1, v, v, top + 2, 0, { c: s.lights[0] });
    place("dot", 4, 4, v, v, top + 2, 0, { c: s.lights[1] });
    place("dot", 2, 2, v, v, top + 2, 0, { c: "white" });
    place("dot", 3, 3, v, v, top + 2, 0, { c: "white" });
  };

  switch (s.style) {
    case "car": {
      // boot and bonnet
      d.slope(...at(0, Wd - 1, 0, 1), 3, Wd, f.dir("-y"), body);
      if (cab0 > 2) fill(0, Wd - 1, 2, cab0 - 1, 3, 3, body);
      bonnet(3);
      // cabin: pillars, side windows, back window, windscreen, roof
      for (const u of [0, Wd - 1]) {
        fill(u, u, cab0, cab0, 3, 4, body);
        fill(u, u, cab1 - 1, cab1, 3, 4, body);
        fill(u, u, cab0 + 1, cab1 - 2, 3, 3, body);
        fill(u, u, cab0 + 1, cab1 - 2, 4, 4, "trans clear");
      }
      fill(1, Wd - 2, cab0, cab0, 3, 3, body);
      fill(1, Wd - 2, cab0, cab0, 4, 4, "trans clear");
      windscreen(cab1);
      seats(cab0 + 1);
      place("steering wheel", 1, 2, cab1 - 2, cab1 - 2, 3, front);
      slab(0, Wd - 1, cab0, cab1, top, roof);
      if (s.sign) place("tile", 2, 3, cab0 + 2, cab0 + 2, top + 2, f.r % 2 === 0 ? 0 : 1, { c: s.sign, n: 2 });
      if (op.kind === "police car") fill(0, Wd - 1, 1, L - 2, 1, 1, trim);
      roofLights(cab0 + 3);
      break;
    }
    case "low":
    case "open": {
      const low = s.style === "low";
      // flat rear deck
      fill(0, Wd - 1, 0, cab0, 3, 3, body);
      if (low) {
        // rear wing: a thin 1x6 plate on two posts
        fill(1, 1, 0, 0, 4, 4, trim);
        fill(4, 4, 0, 0, 4, 4, trim);
        place("plate", 0, Wd - 1, 0, 0, 5, f.r % 2 === 0 ? 0 : 1, { c: trim, n: 106 });
        // racing stripe down the middle
        bonnet(3, 0, 1);
        bonnet(3, 2, 3, trim);
        bonnet(3, 4, 5);
      } else {
        bonnet(3);
        // roll bar and a spare wheel on the back
        fill(0, 0, cab0, cab0, 4, 5, trim);
        fill(Wd - 1, Wd - 1, cab0, cab0, 4, 5, trim);
        fill(0, Wd - 1, cab0, cab0, 6, 6, trim);
        fill(2, 3, 0, 0, 4, 5, "black");
      }
      // cockpit sides
      for (const u of [0, Wd - 1]) fill(u, u, cab0 + 1, cab1 - 2, 3, 3, body);
      windscreen(cab1);
      seats(cab0 + 1);
      place("steering wheel", 1, 2, cab1 - 2, cab1 - 2, 3, front);
      break;
    }
    case "box": {
      // a box body: sides with a window band, a windscreen at the front, a flat roof
      const h0 = 3, h1 = top - 1;
      const bus = op.kind === "bus" || op.kind === "school bus";
      for (let v = cab0; v <= cab1; v++)
        for (const u of [0, Wd - 1]) for (let zz = h0; zz <= h1; zz++) {
          const win = zz === h0 + 1 && v > cab0 && v < cab1 - 1 && (bus || v >= cab1 - 4);
          put(u, v, zz, win ? "trans clear" : zz === h0 && (op.kind === "ambulance" || bus) ? trim : body);
        }
      fill(1, Wd - 2, cab0, cab0, h0, h1, body);
      fill(2, 3, cab0, cab0, h0 + 1, h0 + 1, "trans clear");
      windscreen(cab1);
      fill(1, Wd - 2, cab1 - 1, cab1, h0 + 2, h1, body);
      bonnet(3);
      seats(cab1 - 4);
      place("steering wheel", 1, 2, cab1 - 2, cab1 - 2, 3, front);
      slab(0, Wd - 1, cab0, cab1, top, roof);
      if (bus) for (let v = cab1 - 6; v >= 2; v -= 4) seats(v);
      if (op.kind === "ice cream van") {
        // a big ice cream cone on the roof
        fill(2, 3, cab0 + 2, cab0 + 3, top + 2, top + 2, "tan");
        place("dot", 2, 2, cab0 + 2, cab0 + 2, top + 3, 0, { c: "bright pink" });
        place("dot", 3, 3, cab0 + 3, cab0 + 3, top + 3, 0, { c: "white" });
      }
      roofLights(cab1 - 2);
      break;
    }
    case "cab": {
      // cab-over truck: cab at the front, a bed behind
      const h0 = 3, h1 = top - 1;
      for (let v = cab0; v <= cab1; v++)
        for (const u of [0, Wd - 1]) for (let zz = h0; zz <= h1; zz++) put(u, v, zz, zz === h0 + 1 && v > cab0 && v < cab1 - 1 ? "trans clear" : body);
      fill(1, Wd - 2, cab0, cab0, h0, h1, body);
      windscreen(cab1);
      fill(1, Wd - 2, cab1 - 1, cab1, h0 + 2, h1, body);
      seats(cab1 - 3);
      place("steering wheel", 1, 2, cab1 - 2, cab1 - 2, 3, front);
      slab(0, Wd - 1, cab0, cab1, top, roof);
      roofLights(cab0 + 2);
      const b1 = cab0 - 1;
      if (s.bed === "box") {
        // a closed cargo box
        for (let zz = 3; zz < top; zz++) {
          fill(0, Wd - 1, 0, 0, zz, zz, "white");
          fill(0, 0, 0, b1, zz, zz, "white");
          fill(Wd - 1, Wd - 1, 0, b1, zz, zz, "white");
          fill(0, Wd - 1, b1, b1, zz, zz, "white");
        }
        slab(0, Wd - 1, 0, b1, top, "white", trim);
      } else if (s.bed === "bin") {
        for (let zz = 3; zz < top - 1; zz++) fill(0, Wd - 1, 0, b1, zz, zz, zz === 3 ? "dark gray" : trim);
        d.slope(...at(0, Wd - 1, b1 - 1, b1), top - 1, Wd, f.dir("+y"), trim);
        fill(0, Wd - 1, 0, b1 - 2, top - 1, top - 1, trim);
      } else if (s.bed === "ladder") {
        // lockers along both sides, the turntable ladder on top
        fill(0, Wd - 1, 0, b1, 3, 3, body);
        fill(0, Wd - 1, 0, b1, 4, 4, "light gray");
        fill(1, Wd - 2, 0, b1, 4, 4, body);
        for (const u of [1, 4]) fill(u, u, 1, b1, 5, 5, "white");
        for (let v = 2; v < b1; v += 2) fill(2, 3, v, v, 5, 5, "white");
        fill(2, 3, 0, 0, 5, 6, "dark gray"); // turntable
      }
      break;
    }
    case "tractor": {
      // bonnet at the front, open cab with a roof on four posts at the back
      fill(1, Wd - 2, cab1 + 1, L - 1, 3, 4, body);
      d.curve(...at(1, Wd - 2, L - 2, L - 1), 5, Wd - 2, f.dir("+y"), body, 2);
      fill(1, Wd - 2, cab1 + 1, L - 3, 5, 5, body);
      fill(3, 3, cab1 + 2, cab1 + 2, 6, 7, "black"); // exhaust
      for (const u of [0, Wd - 1]) for (const v of [cab0, cab1]) fill(u, u, v, v, 3, top - 1, "black");
      slab(0, Wd - 1, cab0, cab1, top, body);
      place("seat", 2, 3, cab0 + 1, cab0 + 2, 3, front, { c: "black" });
      place("steering wheel", 2, 3, cab1 - 1, cab1 - 1, 3, front);
      ins("headlight", 1, 1, L - 1, L - 1, 2, 1, front, { c: body, c2: "trans clear" });
      ins("headlight", Wd - 2, Wd - 2, L - 1, L - 1, 2, 1, front, { c: body, c2: "trans clear" });
      break;
    }
  }
  if (op.driver) {
    // the driver stands beside the door (minifigures are posed standing)
    const [x, y] = f.pt(-3, Math.floor(L / 2));
    if (x >= 0 && y >= 0) d.extras.push({ t: "minifig", x, y, z: -1, r: f.r, fig: op.driver, g });
  }
  const [bx0, bx1, by0, by1] = f.box(0, Wd - 1, 0, L - 1);
  zone(d, g, op.label ?? cap(op.kind), bx0, by0, bx1, by1, "smooth");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------------------------------------
// aircraft
// ------------------------------------------------------------------------------------------

function aircraft(d: Design, op: Op<"aircraft">, g: string) {
  if (op.kind === "helicopter") return helicopter(d, op, g);
  const big = op.kind === "airliner";
  const body = op.body ?? "white", trim = op.trim ?? (big ? "dark blue" : "red");
  const span = big ? 22 : 16, L = big ? 22 : 16;
  const fw = 4; // fuselage width
  const W = span;
  const f = new Frame3(op.x, op.y, W, 0, L - 1, op.facing);
  const c0 = Math.floor((span - fw) / 2), c1 = c0 + fw - 1;
  const put = (u: number, v: number, zz: number, c: string) => {
    const [x, y] = f.pt(u, v);
    d.set(x, y, zz, c);
  };
  const at = (u0: number, u1: number, v0: number, v1: number) => {
    const [x0, , y0] = f.box(u0, u1, v0, v1);
    return [x0, y0] as const;
  };
  // landing gear: wheel sets under the nose and under the wings
  for (const v of [L - 5, 5]) {
    const [x, y] = at(c0 + 1, c0 + 2, v, v + 1);
    insertPart(d, { t: "wheel", x, y, z: 0, r: f.r, c: "light gray", c2: "black", g }, 0, 1);
  }
  // fuselage layers 1..3, tapering at the tail
  for (let v = 0; v < L; v++)
    for (let u = c0; u <= c1; u++)
      for (let zz = 1; zz <= 3; zz++) {
        if (v < 3 && zz === 1) continue; // the tail lifts up
        put(u, v, zz, zz === 2 && (u === c0 || u === c1) && v > 3 && v < L - 4 && v % 2 === 0 ? "trans light blue" : zz === 1 ? trim : body);
      }
  // nose: slopes down to the front, cockpit glass
  d.slope(...at(c0, c1, L - 2, L - 1), 3, fw, f.dir("+y"), body);
  for (let u = c0 + 1; u <= c1 - 1; u++) put(u, L - 3, 3, "trans light blue");
  // wings: one brick thick, swept back, wider at the root
  const half = Math.floor((span - fw) / 2);
  const wv = Math.floor(L / 2) - 1;
  for (let i = 1; i <= half; i++) {
    const root = big ? 5 : 4;
    const len = Math.max(2, root - Math.floor((i - 1) / 2));
    const v0 = wv - Math.floor(i / 2);
    for (let v = v0; v < v0 + len; v++) {
      put(c0 - i, v, 2, i === half ? trim : body);
      put(c1 + i, v, 2, i === half ? trim : body);
    }
  }
  // engines under the wings
  for (const u of [c0 - 3, c1 + 2]) for (let v = wv - 1; v <= wv + 1; v++) for (const uu of [u, u + 1]) put(uu, v, 1, "light gray");
  // tail fin and stabilisers
  for (let zz = 4; zz <= (big ? 7 : 6); zz++) for (let v = 0; v <= 2 - Math.floor((zz - 4) / 2); v++) for (const u of [c0 + 1, c0 + 2]) put(u, v, zz, trim);
  for (let u = c0 - 3; u <= c1 + 3; u++) for (const v of [0, 1]) put(u, v, 3, u < c0 || u > c1 ? body : body);
  const [bx0, bx1, by0, by1] = f.box(0, W - 1, 0, L - 1);
  zone(d, g, op.label ?? (big ? "Airliner" : "Plane"), bx0, by0, bx1, by1, "smooth");
}

function helicopter(d: Design, op: Op<"aircraft">, g: string) {
  const body = op.body ?? "red", trim = op.trim ?? "white";
  const W = 4, L = 14;
  const f = new Frame3(op.x, op.y, W, 0, L - 1, op.facing);
  const put = (u: number, v: number, zz: number, c: string) => {
    const [x, y] = f.pt(u, v);
    d.set(x, y, zz, c);
  };
  const fill = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, c: string) => {
    for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) for (let zz = z0; zz <= z1; zz++) put(u, v, zz, c);
  };
  const at = (u0: number, u1: number, v0: number, v1: number) => {
    const [x0, , y0] = f.box(u0, u1, v0, v1);
    return [x0, y0] as const;
  };
  // skids
  fill(0, 0, 5, 12, 0, 0, "black");
  fill(W - 1, W - 1, 5, 12, 0, 0, "black");
  // cabin
  fill(0, W - 1, 6, 12, 1, 1, trim);
  fill(0, W - 1, 6, 12, 2, 3, body);
  fill(1, W - 2, 7, 11, 2, 3, body);
  for (const u of [0, W - 1]) fill(u, u, 9, 11, 3, 3, "trans light blue");
  fill(0, W - 1, 13, 13, 1, 2, "trans light blue");
  fill(0, W - 1, 6, 12, 4, 4, body);
  d.slope(...at(0, W - 1, 12, 13), 3, W, f.dir("+y"), "trans light blue");
  fill(1, 2, 8, 10, 5, 5, "dark gray");
  // tail boom and fin
  fill(1, 2, 0, 5, 3, 3, body);
  fill(1, 2, 0, 1, 4, 5, trim);
  const [rx, ry] = f.pt(1, 9);
  d.extras.push({ t: "rotor", x: rx, y: ry, z: -1, r: 0, c: "dark gray", c2: "black", g });
  const [bx0, bx1, by0, by1] = f.box(0, W - 1, 0, L - 1);
  zone(d, g, op.label ?? "Helicopter", bx0, by0, bx1, by1, "smooth");
}

// ------------------------------------------------------------------------------------------
// rocket
// ------------------------------------------------------------------------------------------

function rocket(d: Design, op: Op<"rocket">, g: string) {
  const body = op.body ?? "white", trim = op.trim ?? "red";
  const { cx, cy } = op;
  const h = op.height;
  const r = h >= 16 ? 2.6 : 2;
  const z0 = op.pad === false ? 0 : 1;
  if (op.pad !== false) {
    for (let x = Math.floor(cx - r - 3); x <= Math.ceil(cx + r + 2); x++) for (let y = Math.floor(cy - r - 3); y <= Math.ceil(cy + r + 2); y++) d.set(x, y, 0, "dark gray");
  }
  const disc = (zz: number, rr: number, c: (x: number, y: number) => string) => {
    for (let x = Math.floor(cx - rr) - 1; x <= Math.ceil(cx + rr) + 1; x++)
      for (let y = Math.floor(cy - rr) - 1; y <= Math.ceil(cy + rr) + 1; y++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rr * rr + 0.2) d.set(x, y, zz, c(x, y));
  };
  const bodyH = h - 4;
  for (let zz = z0; zz < z0 + bodyH; zz++) {
    const band = zz === z0 + 2 || zz === z0 + bodyH - 3;
    disc(zz, r, (x, y) => {
      const win = (zz === z0 + bodyH - 5) && (y + 0.5 > cy + r - 1.2) && Math.abs(x + 0.5 - cx) < 1;
      return win ? "trans light blue" : band ? trim : body;
    });
  }
  // nose cone, rounded with slopes
  for (let i = 0; i < 4; i++) disc(z0 + bodyH + i, r * (1 - (i + 1) / 5), () => (i >= 2 ? trim : body));
  d.smooth([body, trim], true, z0 + bodyH, [Math.floor(cx - r - 1), Math.ceil(cx + r + 1), Math.floor(cy - r - 1), Math.ceil(cy + r + 1)]);
  // fins: four, one brick thick, at the base
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let k = 1; k <= 3; k++)
      for (let zz = z0; zz <= z0 + 3 - k; zz++) {
        const x = Math.floor(cx + dx * (r + k - 0.5)), y = Math.floor(cy + dy * (r + k - 0.5));
        d.set(x, y, zz, trim);
      }
  }
  // flames under? the rocket stands on its pad: a glow of flames around the base
  for (const [dx, dy] of [[-1, -1], [1, 1]]) d.extras.push({ t: "flame", x: Math.floor(cx + dx * (r + 2)), y: Math.floor(cy + dy * (r + 2)), z: -1, r: 0, c: "trans orange", g });
  zone(d, g, op.label ?? "Rocket", Math.floor(cx - r - 3), Math.floor(cy - r - 3), Math.ceil(cx + r + 2), Math.ceil(cy + r + 2));
}

// ------------------------------------------------------------------------------------------
// animals (brick-built, minifigure scale or a bigger display model with scale 2)
// ------------------------------------------------------------------------------------------

interface Beast {
  W: number; // body width
  L: number; // body length
  leg: number; // leg height in layers
  bh: number; // body height in layers
  head: [number, number, number]; // width, length, height
  neck?: number; // extra neck height (giraffe, horse)
  c: string;
  c2: string; // second colour (spots, mane, belly...)
  nose?: string;
  ears?: "up" | "floppy" | "round" | "big" | "none";
  tail?: "up" | "down" | "long" | "curl" | "tuft" | "short";
  spots?: boolean;
  mane?: boolean;
  trunk?: boolean;
  horns?: string;
  biped?: boolean;
  snout?: number;
}

const BEASTS: Record<(typeof ANIMALS)[number], Beast> = {
  dog: { W: 4, L: 8, leg: 2, bh: 3, head: [4, 4, 3], c: "tan", c2: "reddish brown", nose: "black", ears: "floppy", tail: "up", snout: 2 },
  cat: { W: 4, L: 8, leg: 2, bh: 2, head: [4, 3, 3], c: "dark orange", c2: "white", nose: "bright pink", ears: "up", tail: "long", snout: 1 },
  horse: { W: 4, L: 10, leg: 4, bh: 3, head: [2, 4, 2], neck: 3, c: "reddish brown", c2: "dark brown", nose: "dark brown", ears: "up", tail: "down", mane: true },
  zebra: { W: 4, L: 10, leg: 4, bh: 3, head: [2, 4, 2], neck: 3, c: "white", c2: "black", nose: "black", ears: "up", tail: "down", mane: true, spots: true },
  cow: { W: 6, L: 10, leg: 3, bh: 4, head: [4, 3, 3], c: "white", c2: "black", nose: "bright pink", ears: "round", tail: "down", spots: true, horns: "tan", snout: 1 },
  pig: { W: 6, L: 8, leg: 2, bh: 4, head: [4, 3, 3], c: "bright pink", c2: "bright pink", nose: "bright pink", ears: "up", tail: "curl", snout: 1 },
  sheep: { W: 6, L: 8, leg: 2, bh: 4, head: [2, 3, 3], c: "white", c2: "black", nose: "black", ears: "round", tail: "short" },
  elephant: { W: 8, L: 12, leg: 4, bh: 5, head: [6, 4, 5], c: "light gray", c2: "dark gray", ears: "big", tail: "down", trunk: true, horns: "white" },
  lion: { W: 4, L: 10, leg: 3, bh: 3, head: [4, 3, 3], c: "tan", c2: "dark orange", nose: "dark brown", ears: "round", tail: "tuft", mane: true, snout: 1 },
  bear: { W: 6, L: 10, leg: 3, bh: 4, head: [4, 4, 4], c: "reddish brown", c2: "dark brown", nose: "black", ears: "round", tail: "short", snout: 2 },
  giraffe: { W: 4, L: 8, leg: 6, bh: 3, head: [2, 3, 2], neck: 8, c: "yellow", c2: "dark orange", nose: "dark brown", ears: "up", tail: "down", spots: true, horns: "dark orange" },
  dinosaur: { W: 4, L: 10, leg: 4, bh: 4, head: [4, 6, 4], c: "green", c2: "bright green", ears: "none", tail: "long", biped: true },
  rabbit: { W: 4, L: 6, leg: 1, bh: 3, head: [4, 3, 3], c: "white", c2: "bright pink", nose: "bright pink", ears: "up", tail: "short" },
  fox: { W: 4, L: 8, leg: 2, bh: 2, head: [4, 3, 3], c: "orange", c2: "white", nose: "black", ears: "up", tail: "long", snout: 2 },
};

function animal(d: Design, op: Op<"animal">, g: string) {
  const b = BEASTS[op.species];
  const k = op.scale ?? 1;
  const c = op.color ?? b.c, c2 = op.color2 ?? b.c2;
  const W = b.W * k, Lb = b.L * k, leg = b.leg * k, bh = b.bh * k;
  const [hw, hl, hh] = [b.head[0] * k, b.head[1] * k, b.head[2] * k];
  const snout = (b.snout ?? 0) * k;
  const neck = (b.neck ?? 0) * k;
  const tailLen = (b.tail === "long" ? 6 : 2) * k;
  const back = b.tail === "long" ? tailLen : 1;
  const L = back + Lb + Math.max(0, hl - (neck ? 0 : 1)) + snout + 1;
  const earW = b.ears === "big" ? 2 * k : 0;
  const Wt = Math.max(W, hw + 2 * earW);
  const f = new Frame3(op.x, op.y, Wt, 0, L - 1, op.facing);
  const off = Math.floor((Wt - W) / 2);
  const put = (u: number, v: number, zz: number, col: string) => {
    if (u < 0 || u >= Wt || v < 0 || v >= L) return;
    const [x, y] = f.pt(u, v);
    d.set(x, y, zz, col);
  };
  const fill = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, col: string | ((u: number, v: number, z: number) => string)) => {
    for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) for (let zz = z0; zz <= z1; zz++) put(u, v, zz, typeof col === "string" ? col : col(u, v, zz));
  };
  // patchy coat (cow, giraffe) or stripes (zebra), always the same for the same model
  const coat = (u: number, v: number, zz: number) => {
    if (!b.spots) return c;
    if (op.species === "zebra") return (v + zz) % 3 === 0 ? c2 : c;
    const hsh = ((Math.floor(u / (2 * k)) * 73856093) ^ (Math.floor(v / (2 * k)) * 19349663) ^ (Math.floor(zz / (2 * k)) * 83492791)) >>> 0;
    return hsh % 5 === 0 ? c2 : c;
  };
  const v0 = back, v1 = back + Lb - 1; // body along v
  const bz0 = leg, bz1 = leg + bh - 1;
  const lw = Math.max(1, Math.floor(W / 3)); // leg thickness
  const legC = op.species === "sheep" ? c2 : op.species === "dinosaur" ? c : c;

  if (b.biped) {
    // big back legs, small arms, body leaning forward, long tail balancing it
    for (const u of [off, off + W - lw - 1]) fill(u, u + lw, v0 + 1, v0 + 2 * k, 0, leg - 1, legC);
    fill(off, off + W - 1, v0, v1, bz0, bz1, coat);
    fill(off, off + W - 1, v1 - 2 * k, v1, bz1 + 1, bz1 + 2 * k, c);
    fill(off + 1, off + W - 2, v0, v1 - 1, bz0, bz0, c2); // belly
    for (const u of [off, off + W - 1]) fill(u, u, v1 - 1, v1, bz0 - 1, bz0 - 1, c); // little arms
    // tail
    for (let i = 1; i <= back; i++) fill(off + 1, off + W - 2, v0 - i, v0 - i, bz0 + Math.floor((i - 1) / 3), bz0 + Math.floor((i - 1) / 3) + 1, c);
  } else {
    // legs at the four corners
    for (const u of [off, off + W - lw]) for (const v of [v0, v1 - lw + 1]) fill(u, u + lw - 1, v, v + lw - 1, 0, leg - 1, legC);
    if (op.species === "elephant") for (const u of [off, off + W - lw]) for (const v of [v0, v1 - lw + 1]) fill(u, u + lw - 1, v, v + lw - 1, 0, 0, c2);
    fill(off, off + W - 1, v0, v1, bz0, bz1, coat);
    if (op.species === "sheep") fill(off - 0, off + W - 1, v0, v1, bz1 + 1, bz1 + 1, c); // fluffy top
    if (c2 !== c && !b.spots && !b.mane && op.species !== "sheep") fill(off + 1, off + W - 2, v0 + 1, v1 - 1, bz0, bz0, c2); // belly
    // tail
    const tz = bz1;
    switch (b.tail) {
      case "up": fill(off + Math.floor(W / 2) - 1, off + Math.floor(W / 2) - 1, v0 - 1, v0 - 1, tz, tz + 2 * k, c); break;
      case "down": fill(off + Math.floor(W / 2) - 1, off + Math.floor(W / 2), v0 - 1, v0 - 1, Math.max(1, tz - 2 * k), tz, b.mane ? c2 : op.species === "elephant" ? c : c2); break;
      case "long":
        // each step overlaps the next by a layer, so the bricks can lock along the whole tail
        for (let i = 1; i <= back; i++) for (const zz of new Set([tz + Math.floor(i / 2), tz + Math.floor((i + 1) / 2)])) put(off + Math.floor(W / 2) - 1, v0 - i, zz, i > back - 2 ? c2 : c);
        break;
      case "curl": fill(off + Math.floor(W / 2) - 1, off + Math.floor(W / 2) - 1, v0 - 1, v0 - 1, tz, tz + 1, c); break;
      case "tuft": fill(off + Math.floor(W / 2) - 1, off + Math.floor(W / 2) - 1, v0 - 1, v0 - 1, tz - 2, tz, c); put(off + Math.floor(W / 2) - 1, v0 - 1, tz - 3, c2); break;
      case "short": put(off + Math.floor(W / 2) - 1, v0 - 1, tz, c); break;
    }
  }

  // neck and head at the front
  const hu0 = Math.floor((Wt - hw) / 2), hu1 = hu0 + hw - 1;
  let hz0 = bz1 - Math.floor(hh / 2) + 1;
  let hv0 = v1 - (b.biped ? 1 : 0);
  if (neck) {
    // the neck rises from the front of the body, leaning forward
    const nw = Math.max(2, hw);
    const nu0 = Math.floor((Wt - nw) / 2);
    for (let i = 0; i < neck; i++) {
      const v = v1 - 1 + Math.floor(i / 3);
      fill(nu0, nu0 + nw - 1, v, v + 1, bz1 + 1 + i, bz1 + 1 + i, (u, vv, zz) => (b.mane && vv === v ? c2 : coat(u, vv, zz)));
    }
    hz0 = bz1 + neck - 1;
    hv0 = v1 + Math.floor((neck - 1) / 3);
  }
  fill(hu0, hu1, hv0, hv0 + hl - 1, hz0, hz0 + hh - 1, (u, v, zz) => (b.spots && op.species !== "cow" ? coat(u, v, zz) : c));
  // mane around the head (lion) or along the neck (horse handled above)
  if (b.mane && !neck) {
    fill(hu0 - 1, hu1 + 1, hv0 - 1, hv0, hz0 - 1, hz0 + hh, c2);
  }
  const hv1 = hv0 + hl - 1;
  // snout / muzzle
  if (snout) fill(hu0 + Math.floor(hw / 2) - 1, hu0 + Math.floor(hw / 2), hv1 + 1, hv1 + snout, hz0, hz0 + Math.max(0, Math.floor(hh / 2) - 1), op.species === "cow" || op.species === "pig" ? b.nose ?? c : c);
  if (b.nose) {
    // with no muzzle the nose sits in the face itself, held by the head above it
    const nv = hv1 + snout;
    if (!snout) fill(hu0 + Math.floor(hw / 2) - 1, hu0 + Math.floor(hw / 2), nv, nv, hz0, hz0, b.nose);
    else fill(hu0 + Math.floor(hw / 2) - 1, hu0 + Math.floor(hw / 2), nv, nv, hz0 + Math.max(0, Math.floor(hh / 2) - 1), hz0 + Math.max(0, Math.floor(hh / 2) - 1), b.nose);
  }
  // eyes on the face
  const ez = hz0 + hh - 2;
  if (hw >= 3) {
    put(hu0, hv1, ez, "black");
    put(hu1, hv1, ez, "black");
  } else {
    put(hu0, hv1 - 1, ez + 1, "black");
    put(hu1, hv1 - 1, ez + 1, "black");
  }
  // ears
  const top = hz0 + hh;
  switch (b.ears) {
    case "up": put(hu0, hv0 + 1, top, c); put(hu1, hv0 + 1, top, c); if (k > 1) { put(hu0, hv0 + 1, top + 1, c); put(hu1, hv0 + 1, top + 1, c); } break;
    case "floppy": fill(hu0 - 1, hu0 - 1, hv0 + 1, hv0 + 1 + k, hz0, top - 1, c2); fill(hu1 + 1, hu1 + 1, hv0 + 1, hv0 + 1 + k, hz0, top - 1, c2); break;
    case "round": put(hu0, hv0, top, c2 === c ? c : c); put(hu1, hv0, top, c); break;
    case "big": fill(hu0 - earW, hu0 - 1, hv0, hv0 + 1, hz0, top - 1, c); fill(hu1 + 1, hu1 + earW, hv0, hv0 + 1, hz0, top - 1, c); break;
  }
  if (b.horns) {
    if (op.species === "elephant") {
      // tusks
      put(hu0 + 1, hv1 + 1, hz0, b.horns);
      put(hu1 - 1, hv1 + 1, hz0, b.horns);
    } else {
      put(hu0, hv0, top, b.horns);
      put(hu1, hv0, top, b.horns);
    }
  }
  if (b.trunk) {
    const tu = Math.floor((Wt - 2) / 2);
    fill(tu, tu + 1, hv1 + 1, hv1 + 1, Math.max(1, hz0 - 2 * k), hz0 + Math.floor(hh / 2), c);
    fill(tu, tu + 1, hv1 + 2, hv1 + 2, Math.max(1, hz0 - 2 * k), Math.max(1, hz0 - 2 * k), c);
  }
  if (op.species === "dinosaur") {
    // spikes down the back and teeth
    for (let v = v0; v <= v1; v += 2) put(off + Math.floor(W / 2) - 1, v, bz1 + 1, c2);
    for (let u = hu0; u <= hu1; u++) put(u, hv1, hz0, "white");
  }
  // round off the back and the head a little
  const [bx0, bx1, by0, by1] = f.box(0, Wt - 1, 0, L - 1);
  // round off the body and head, but not the tail (its steps must stay bricks to hold together)
  const [sx0, sx1, sy0, sy1] = f.box(0, Wt - 1, v0, L - 1);
  d.smooth(b.spots ? [c, c2] : [c], true, Math.max(1, bz1), [sx0, sx1, sy0, sy1]);
  zone(d, g, op.label ?? cap(op.species), bx0, by0, bx1, by1);
}

// ------------------------------------------------------------------------------------------
// roads and free-form voxels
// ------------------------------------------------------------------------------------------

/** A road on a baseplate: dark grey 2x2 tiles... too many parts, so the road is the plate itself and this adds the markings. */
function road(d: Design, op: Op<"road">, g: string) {
  const alongX = Math.abs(op.x1 - op.x0) >= Math.abs(op.y1 - op.y0);
  const c = op.lines ?? "white";
  if (alongX) {
    const y = Math.round((op.y0 + op.y1) / 2);
    for (let x = Math.min(op.x0, op.x1); x + 3 <= Math.max(op.x0, op.x1); x += 6) d.extras.push({ t: "tile", n: 4, x, y, z: -1, r: 0, c, g });
  } else {
    const x = Math.round((op.x0 + op.x1) / 2);
    for (let y = Math.min(op.y0, op.y1); y + 3 <= Math.max(op.y0, op.y1); y += 6) d.extras.push({ t: "tile", n: 4, x, y, z: -1, r: 1, c, g });
  }
  zone(d, g, op.label ?? "Road", Math.min(op.x0, op.x1), Math.min(op.y0, op.y1), Math.max(op.x0, op.x1), Math.max(op.y0, op.y1));
}

function voxels(d: Design, op: Op<"voxels">, g: string) {
  let maxX = 0, maxY = 0;
  op.layers.forEach((rows, zi) =>
    rows.forEach((row, yi) =>
      [...row].forEach((ch, xi) => {
        const c = op.key[ch];
        if (!c) return;
        d.set(op.x + xi, op.y + yi, op.z + zi, c);
        maxX = Math.max(maxX, xi);
        maxY = Math.max(maxY, yi);
      }),
    ),
  );
  zone(d, g, op.label ?? "Model", op.x, op.y, op.x + maxX, op.y + maxY);
}

export type { Dir };
export { opening, rOf };
