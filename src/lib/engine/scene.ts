/**
 * Scene builders: high-level ops that design a whole sub-assembly the way a set designer would
 * (a house with a door, windows and a roof; a tower; a brick-built dragon; a squad of minifigures;
 * props and spell effects). Each one writes plain cells and sloped parts into the Design and adds
 * placed parts (extras) and a zone for the instruction steps.
 */
import { z } from "zod";
import { COLOR_NAMES } from "./catalog";
import type { Design, Dir } from "./design";
import { EXTRA_KINDS, FigSchema, footprint, type Extra, type ExtraKind, type Fig } from "./extras";

const color = z.enum(COLOR_NAMES as [string, ...string[]]);
const int = z.number().int();
const facing = z.enum(["+x", "-x", "+y", "-y"]);
const g = z.string().max(24).optional();

export const SCENE_OP_SCHEMAS = [
  z.object({
    op: z.literal("building"),
    x: int, y: int, w: int, d: int,
    floors: z.number().int().min(1).max(3),
    wall: color, trim: color.optional(), roof: color,
    roofStyle: z.enum(["gable", "flat"]).optional(),
    door: facing,
    window: color.optional(), glass: color.optional(),
    label: z.string().max(40).optional(), g,
  }),
  z.object({
    op: z.literal("tower"),
    cx: z.number(), cy: z.number(), r: z.number().min(1.5).max(5),
    height: int, wall: color, roof: color, top: z.enum(["cone", "battlements"]).optional(),
    window: color.optional(), glass: color.optional(), face: facing.optional(), flag: color.optional(),
    label: z.string().max(40).optional(), g,
  }),
  z.object({
    op: z.literal("dragon"),
    x: int, y: int, facing,
    body: color, belly: color.optional(), wings: color.optional(), horns: color.optional(), eyes: color.optional(),
    fire: z.boolean().optional(), label: z.string().max(40).optional(), g,
  }),
  z.object({ op: z.literal("figure"), x: int, y: int, facing, fig: FigSchema, label: z.string().max(40).optional(), g }),
  z.object({
    op: z.literal("army"),
    x: int, y: int, facing, count: z.number().int().min(1).max(12), perRow: z.number().int().min(1).max(6).optional(),
    fig: FigSchema, vary: z.array(FigSchema.partial()).max(6).optional(), label: z.string().max(40).optional(), g,
  }),
  z.object({
    op: z.literal("prop"),
    t: z.enum(EXTRA_KINDS.filter((k) => k !== "minifig" && k !== "window" && k !== "window tall" && k !== "door" && k !== "wing") as [ExtraKind, ...ExtraKind[]]),
    x: int, y: int, facing: facing.optional(), color: color.optional(), color2: color.optional(), g,
  }),
  z.object({ op: z.literal("path"), x0: int, y0: int, x1: int, y1: int, color, g }),
  z.object({
    op: z.literal("wall"),
    x0: int, y0: int, x1: int, y1: int,
    height: z.number().int().min(3).max(16), color, top: color.optional(),
    gate: z.number().int().optional(), gateColor: color.optional(),
    label: z.string().max(40).optional(), g,
  }),
  z.object({
    op: z.literal("hill"),
    cx: z.number(), cy: z.number(), rx: z.number().min(1), ry: z.number().min(1),
    height: z.number().int().min(1).max(10), color, top: color.optional(),
    label: z.string().max(40).optional(), g,
  }),
  z.object({
    op: z.literal("ship"),
    x: int, y: int, facing,
    hull: color, trim: color.optional(), deck: color.optional(), sail: color.optional(), mark: color.optional(), flag: color.optional(),
    label: z.string().max(40).optional(), g,
  }),
] as const;
export const SceneOpSchema = z.discriminatedUnion("op", SCENE_OP_SCHEMAS);
export type SceneOp = z.infer<typeof SceneOpSchema>;
export const SCENE_OPS = ["building", "tower", "dragon", "figure", "army", "prop", "path", "wall", "hill", "ship"] as const;

const R: Record<string, number> = { "+y": 0, "+x": 1, "-y": 2, "-x": 3 };
export const rOf = (f: string) => R[f] ?? 0;
/** Local frame: u across, v forward. Turn a local direction into a world one for an object facing `f`. */
const U_OF: Record<string, Dir> = { "+y": "+x", "-y": "-x", "+x": "-y", "-x": "+y" };
const OPP: Record<Dir, Dir> = { "+x": "-x", "-x": "+x", "+y": "-y", "-y": "+y" };
function turnDir(local: Dir, f: string): Dir {
  if (local === "+y") return f as Dir;
  if (local === "-y") return OPP[f as Dir];
  if (local === "+x") return U_OF[f];
  return OPP[U_OF[f]];
}

/** Maps a local box (u, v, z) of an object facing `f`, anchored at (x, y) with local size W x L, to world. */
class Frame3 {
  constructor(
    private x: number,
    private y: number,
    private W: number,
    private vmin: number,
    private vmax: number,
    private f: string,
  ) {}
  pt(u: number, v: number): [number, number] {
    const { x, y, W, vmin, vmax } = this;
    switch (this.f) {
      case "+y": return [x + u, y + (v - vmin)];
      case "-y": return [x + (W - 1 - u), y + (vmax - v)];
      case "+x": return [x + (v - vmin), y + (W - 1 - u)];
      default: return [x + (vmax - v), y + u];
    }
  }
  box(u0: number, u1: number, v0: number, v1: number): [number, number, number, number] {
    const a = this.pt(u0, v0), b = this.pt(u1, v1);
    return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  }
  dir(local: Dir) {
    return turnDir(local, this.f);
  }
  get r() {
    return rOf(this.f);
  }
}

/** Deterministic little variations (no randomness between runs). */
const pick = <T,>(arr: T[], i: number) => arr[((i % arr.length) + arr.length) % arr.length];

export function applySceneOp(d: Design, op: SceneOp, counter: { n: number }) {
  const gid = (base: string) => op.g ?? `${base}${counter.n++}`;
  switch (op.op) {
    case "building": return building(d, op, gid("house"));
    case "tower": return tower(d, op, gid("tower"));
    case "dragon": return dragon(d, op, gid("dragon"));
    case "wall": return wall(d, op, gid("wall"));
    case "hill": return hill(d, op, gid("ground"));
    case "ship": return ship(d, op, gid("ship"));
    case "figure": {
      const g = op.g ?? "figures";
      addExtra(d, { t: "minifig", x: op.x, y: op.y, z: -1, r: rOf(op.facing), fig: op.fig, g });
      zone(d, g, op.label ?? "Minifigures", op.x, op.y, op.x + 1, op.y + 1);
      return;
    }
    case "army": {
      const g = op.g ?? `army${counter.n++}`;
      const per = op.perRow ?? Math.min(op.count, 3);
      const fr = rOf(op.facing);
      // rows go across the facing direction, 3 studs apart; rank behind rank 3 studs back
      for (let i = 0; i < op.count; i++) {
        const col = i % per, row = Math.floor(i / per);
        const v = op.vary?.length ? { ...op.fig, ...pick(op.vary, i) } : op.fig;
        const across = col * 3, back = row * 3;
        let x = op.x, y = op.y;
        if (op.facing === "+y") { x += across; y -= back; }
        else if (op.facing === "-y") { x += across; y += back; }
        else if (op.facing === "+x") { x -= back; y += across; }
        else { x += back; y += across; }
        addExtra(d, { t: "minifig", x, y, z: -1, r: fr, fig: v as Fig, g });
      }
      const xs: number[] = [], ys: number[] = [];
      for (const e of d.extras.filter((e) => e.g === g)) {
        const [w, dd] = footprint(e);
        xs.push(e.x, e.x + w - 1);
        ys.push(e.y, e.y + dd - 1);
      }
      zone(d, g, op.label ?? "Minifigure squad", Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
      return;
    }
    case "prop": {
      const g = op.g ?? "props";
      addExtra(d, { t: op.t, x: op.x, y: op.y, z: -1, r: rOf(op.facing ?? "+y"), c: op.color, c2: op.color2, g });
      zone(d, g, op.g ? cap(op.g) : "Details", op.x, op.y, op.x, op.y);
      return;
    }
    case "path": {
      const g = op.g ?? "props";
      for (let x = Math.min(op.x0, op.x1); x <= Math.max(op.x0, op.x1); x += 2)
        for (let y = Math.min(op.y0, op.y1); y <= Math.max(op.y0, op.y1); y += 2)
          addExtra(d, { t: "path tile", x, y, z: -1, r: 0, c: op.color, g });
      zone(d, g, op.g ? cap(op.g) : "Details", op.x0, op.y0, op.x1, op.y1);
      return;
    }
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function addExtra(d: Design, e: Extra) {
  d.extras.push(e);
}

function zone(d: Design, g: string, label: string, x0: number, y0: number, x1: number, y1: number) {
  const z = d.zones.find((zz) => zz.g === g);
  if (z) {
    z.x0 = Math.min(z.x0, x0); z.y0 = Math.min(z.y0, y0); z.x1 = Math.max(z.x1, x1); z.y1 = Math.max(z.y1, y1);
  } else d.zones.push({ g, label, x0, y0, x1, y1 });
}

/** Cut a wall opening and put a window or door in it. (x, y) is the min corner, facing out along `f`. */
function opening(d: Design, kind: "window" | "window tall" | "door", x: number, y: number, z: number, f: string, c: string, c2: string, g: string) {
  const tmp: Extra = { t: kind, x, y, z: z * 3, r: rOf(f), c, c2, g };
  const [w, dd] = footprint(tmp);
  const h = kind === "door" ? 6 : kind === "window tall" ? 3 : 2;
  for (let xx = x; xx < x + w; xx++)
    for (let yy = y; yy < y + dd; yy++)
      for (let zz = z; zz < z + h; zz++) {
        const k = `${xx},${yy},${zz}`;
        d.cells.delete(k);
        d.voids.add(k);
      }
  d.frames.push({ x, y, z, w, d: dd, h });
  d.extras.push(tmp);
}

// ---------------- building ----------------

function building(d: Design, op: Extract<SceneOp, { op: "building" }>, g: string) {
  const { x, y, wall, roof } = op;
  const even = (n: number) => Math.max(6, n + (n % 2));
  const w = even(op.w), dd = even(op.d);
  const trim = op.trim ?? wall;
  const win = op.window ?? "white", glass = op.glass ?? "trans light blue";
  const F = 6; // layers per floor (a door is 6 bricks tall)
  const H = F * op.floors;
  // walls, hollow
  d.box(x, x + w - 1, y, y + dd - 1, 0, H - 1, wall);
  d.remove(x + 1, x + w - 2, y + 1, y + dd - 2, 0, H - 1);
  // corner quoins and a band at each floor line
  for (const [cx, cy] of [[x, y], [x + w - 1, y], [x, y + dd - 1], [x + w - 1, y + dd - 1]]) d.paint(cx, cx, cy, cy, 0, H - 1, trim);
  for (let f = 1; f <= op.floors; f++) d.paint(x, x + w - 1, y, y + dd - 1, f * F - 1, f * F - 1, trim);
  // a floor slab for upper floors (keeps the walls tied together)
  for (let f = 1; f < op.floors; f++) d.box(x + 1, x + w - 2, y + 1, y + dd - 2, f * F - 1, f * F - 1, trim);

  // door centred on the door wall
  const side = op.door;
  const along = side === "+y" || side === "-y" ? w : dd;
  const dpos = Math.floor((along - 4) / 2);
  const doorAt = (s: string, pos: number): [number, number] =>
    s === "+y" ? [x + pos, y + dd - 1] : s === "-y" ? [x + pos, y] : s === "+x" ? [x + w - 1, y + pos] : [x, y + pos];
  {
    const [dx, dy] = doorAt(side, dpos);
    opening(d, "door", dx, dy, 0, side, trim, pick(["reddish brown", "dark red", "dark blue"], w + dd), g);
  }
  // windows: on every wall, both sides of the door, each floor
  for (const s of ["+y", "-y", "+x", "-x"]) {
    const len = s === "+y" || s === "-y" ? w : dd;
    const slots: number[] = [];
    if (s === side) {
      if (dpos >= 4) slots.push(Math.max(2, dpos - 3), Math.min(len - 4, dpos + 5));
    } else {
      for (let p = 2; p + 2 <= len - 2; p += 4) slots.push(p);
      if (slots.length > 3) slots.splice(1, slots.length - 2);
    }
    for (let f = 0; f < op.floors; f++)
      for (const p of slots) {
        if (f === 0 && s === side && Math.abs(p - dpos) < 4 && p < dpos + 4 && p + 2 > dpos) continue;
        const [wx, wy] = doorAt(s, p);
        opening(d, f === 0 ? "window tall" : "window", wx, wy, f * F + 1, s, win, glass, g);
      }
  }

  // roof
  if ((op.roofStyle ?? "gable") === "flat") {
    d.box(x, x + w - 1, y, y + dd - 1, H, H, roof);
    for (let i = x; i < x + w; i += 2) {
      d.set(i, y, H + 1, roof);
      d.set(i, y + dd - 1, H + 1, roof);
    }
  } else {
    // gable roof, ridge along the longer side, with one stud of overhang
    const alongX = w >= dd;
    const span = alongX ? dd + 2 : w + 2; // across the ridge
    const len = alongX ? w + 2 : dd + 2;
    const a0 = alongX ? y - 1 : x - 1; // first row across
    const l0 = alongX ? x - 1 : y - 1;
    for (let k = 0; ; k++) {
      const rem = span - 2 * k;
      const zz = H + k;
      if (rem <= 1) break;
      if (rem <= 3) {
        // ridge on top
        const r0 = a0 + k + (rem === 3 ? 0 : 0);
        if (alongX) d.ridge(l0, r0, zz, len, "y", roof);
        else d.ridge(r0, l0, zz, len, "x", roof);
        if (rem === 3) {
          // one leftover row: fill under nothing, simply skip
        }
        break;
      }
      const lo = a0 + k, hi = a0 + span - 1 - k;
      if (alongX) {
        d.slope(l0, hi - 1, zz, len, "+y", roof);
        d.slope(l0, lo, zz, len, "-y", roof);
        // gable fill (wall colour at the two ends, roof colour inside)
        if (hi - 2 >= lo + 2) {
          d.box(x + 1, x + w - 2, lo + 2, hi - 2, zz, zz, roof);
          d.box(x, x, lo + 2, hi - 2, zz, zz, wall);
          d.box(x + w - 1, x + w - 1, lo + 2, hi - 2, zz, zz, wall);
        }
      } else {
        d.slope(hi - 1, l0, zz, len, "+x", roof);
        d.slope(lo, l0, zz, len, "-x", roof);
        if (hi - 2 >= lo + 2) {
          d.box(lo + 2, hi - 2, y + 1, y + dd - 2, zz, zz, roof);
          d.box(lo + 2, hi - 2, y, y, zz, zz, wall);
          d.box(lo + 2, hi - 2, y + dd - 1, y + dd - 1, zz, zz, wall);
        }
      }
    }
  }
  zone(d, g, op.label ?? "House", x - 1, y - 1, x + w, y + dd);
}

// ---------------- tower ----------------

function tower(d: Design, op: Extract<SceneOp, { op: "tower" }>, g: string) {
  const { cx, cy, r, wall, roof } = op;
  const h = Math.max(4, op.height);
  // hollow round walls
  for (let zz = 0; zz < h; zz++)
    for (let x = Math.floor(cx - r) - 1; x <= Math.ceil(cx + r) + 1; x++)
      for (let y = Math.floor(cy - r) - 1; y <= Math.ceil(cy + r) + 1; y++) {
        const dd = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
        if (dd <= r * r + 0.15 && dd >= (r - 1.05) ** 2) d.set(x, y, zz, wall);
      }
  const face = op.face ?? "+y";
  // windows up the front: every 4 layers
  const win = op.window ?? "white", glass = op.glass ?? "trans light blue";
  for (let zz = 2; zz + 2 < h; zz += 5) {
    const off = Math.floor(cx) - 1;
    const offy = Math.floor(cy) - 1;
    let wx = off, wy = offy;
    if (face === "+y") wy = Math.floor(cy + r - 0.6);
    else if (face === "-y") wy = Math.floor(cy - r + 0.2);
    else if (face === "+x") wx = Math.floor(cx + r - 0.6);
    else wx = Math.floor(cx - r + 0.2);
    // window needs a straight bit of wall: check the cells exist
    const tmp: Extra = { t: "window", x: wx, y: wy, z: 0, r: rOf(face), g };
    const [fw, fd] = footprint(tmp);
    let ok = true;
    for (let xx = wx; xx < wx + fw; xx++) for (let yy = wy; yy < wy + fd; yy++) if (!d.cells.has(`${xx},${yy},${zz}`)) ok = false;
    if (ok) opening(d, "window", wx, wy, zz, face, win, glass, g);
  }
  if ((op.top ?? "cone") === "cone") {
    // floor plate on top, then a cone roof rounded with slopes
    for (let x = Math.floor(cx - r) - 1; x <= Math.ceil(cx + r) + 1; x++)
      for (let y = Math.floor(cy - r) - 1; y <= Math.ceil(cy + r) + 1; y++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= (r + 0.5) ** 2 + 0.15) d.set(x, y, h, roof);
    const layers = Math.max(3, Math.round(r * 1.6));
    for (let i = 1; i <= layers; i++) {
      const rr = (r + 0.5) * (1 - i / (layers + 1));
      if (rr < 0.5) break;
      for (let x = Math.floor(cx - rr) - 1; x <= Math.ceil(cx + rr) + 1; x++)
        for (let y = Math.floor(cy - rr) - 1; y <= Math.ceil(cy + rr) + 1; y++)
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rr * rr + 0.3) d.set(x, y, h + i, roof);
    }
    d.smooth([roof], true, h);
    zone(d, g, op.label ?? "Tower", Math.floor(cx - r - 1), Math.floor(cy - r - 1), Math.ceil(cx + r + 1), Math.ceil(cy + r + 1));
    // a glowing crystal on the very top: on the highest cell (or slope top with a stud) near the middle
    let best: { x: number; y: number; z: number } | null = null;
    for (let zz = h; zz <= h + layers + 2; zz++)
      for (let x = Math.floor(cx) - 2; x <= Math.floor(cx) + 1; x++)
        for (let y = Math.floor(cy) - 2; y <= Math.floor(cy) + 1; y++) {
          const k = `${x},${y},${zz}`;
          const ok = (d.cells.has(k) || d.ecells.get(k)?.info.stud) && !d.cells.has(`${x},${y},${zz + 1}`) && !d.ecells.has(`${x},${y},${zz + 1}`);
          if (ok && (!best || zz > best.z || (zz === best.z && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < Math.hypot(best.x + 0.5 - cx, best.y + 0.5 - cy)))) best = { x, y, z: zz };
        }
    if (best) d.extras.push({ t: "spell orb", x: best.x, y: best.y, z: (best.z + 1) * 3, r: 0, c: "trans purple", c2: "trans light blue", g });
  } else {
    for (let x = Math.floor(cx - r) - 1; x <= Math.ceil(cx + r) + 1; x++)
      for (let y = Math.floor(cy - r) - 1; y <= Math.ceil(cy + r) + 1; y++) {
        const dd = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
        if (dd <= r * r + 0.15) d.set(x, y, h, wall);
        if (dd <= r * r + 0.15 && dd >= (r - 1.05) ** 2 && (x + y) % 2 === 0) d.set(x, y, h + 1, wall);
      }
    if (op.flag) {
      // a banner on the walkway behind the battlements (back of the tower)
      const fx = Math.floor(cx), fy = Math.floor(cy - r + 0.5);
      for (const [ax, ay] of [[fx, fy], [fx - 1, fy], [fx, fy + 1], [fx - 1, fy + 1]])
        if (d.cells.has(`${ax},${ay},${h}`) && !d.cells.has(`${ax},${ay},${h + 1}`)) {
          d.extras.push({ t: "flag", x: ax, y: ay, z: (h + 1) * 3, r: 0, c: op.flag, g });
          break;
        }
    }
    zone(d, g, op.label ?? "Tower", Math.floor(cx - r - 1), Math.floor(cy - r - 1), Math.ceil(cx + r + 1), Math.ceil(cy + r + 1));
  }
}

// ---------------- dragon ----------------

/** A brick-built dragon (pre-designed sub-assembly, about 130 parts) standing on its four feet. */
function dragon(d: Design, op: Extract<SceneOp, { op: "dragon" }>, g: string) {
  const e: Extra = {
    t: "dragon", x: op.x, y: op.y, z: -1, r: rOf(op.facing), g,
    dragon: { body: op.body, belly: op.belly ?? "dark orange", wings: op.wings ?? op.belly ?? op.body, horns: op.horns ?? "pearl gold", eyes: op.eyes ?? "trans yellow", fire: op.fire ?? true },
  };
  d.extras.push(e);
  const [w, dd] = footprint(e);
  zone(d, g, op.label ?? "Dragon", op.x, op.y, op.x + w - 1, op.y + dd - 1);
}

// ---------------- castle wall ----------------

/** A 2-stud-thick wall along x or y from (x0, y0) to (x1, y1), with battlements and an optional gate. */
function wall(d: Design, op: Extract<SceneOp, { op: "wall" }>, g: string) {
  const alongX = Math.abs(op.x1 - op.x0) >= Math.abs(op.y1 - op.y0);
  const a0 = alongX ? Math.min(op.x0, op.x1) : Math.min(op.y0, op.y1);
  const a1 = alongX ? Math.max(op.x0, op.x1) : Math.max(op.y0, op.y1);
  const c0 = alongX ? op.y0 : op.x0;
  const h = op.height, top = op.top ?? op.color;
  const at = (a: number, c: number): [number, number] => (alongX ? [a, c] : [c, a]);
  for (let a = a0; a <= a1; a++)
    for (let c = c0; c <= c0 + 1; c++) {
      const [x, y] = at(a, c);
      for (let zz = 0; zz < h; zz++) d.set(x, y, zz, zz === h - 1 ? top : op.color);
      // battlements: merlons on the outer row every other stud
      if (c === c0 && (a - a0) % 2 === 0) d.set(x, y, h, top);
    }
  if (op.gate !== undefined) {
    const gw = 4, gh = Math.min(6, h - 2);
    const g0 = Math.max(a0 + 1, Math.min(a1 - gw, a0 + op.gate));
    for (let a = g0; a < g0 + gw; a++)
      for (let c = c0; c <= c0 + 1; c++) {
        const [x, y] = at(a, c);
        for (let zz = 0; zz < gh; zz++) {
          d.cells.delete(`${x},${y},${zz}`);
          d.voids.add(`${x},${y},${zz}`);
        }
      }
    // arch: inverted slopes are approximated by a lintel in the gate colour
    const gc = op.gateColor ?? "dark gray";
    for (let a = g0 - 1; a <= g0 + gw; a++)
      for (let c = c0; c <= c0 + 1; c++) {
        const [x, y] = at(a, c);
        if (d.cells.has(`${x},${y},${gh}`)) d.set(x, y, gh, gc);
      }
  }
  const [xa, ya] = at(a0, c0), [xb, yb] = at(a1, c0 + 1);
  zone(d, g, op.label ?? "Castle wall", Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb));
}

// ---------------- ground (hill / island) ----------------

/** A rounded mound of bricks (an island, a hill, a rocky outcrop), stepped and smoothed with slopes. */
function hill(d: Design, op: Extract<SceneOp, { op: "hill" }>, g: string) {
  const { cx, cy, rx, ry, height, color } = op;
  const top = op.top ?? color;
  for (let zz = 0; zz < height; zz++) {
    const k = 1 - (zz / height) ** 1.6;
    const ax = rx * Math.sqrt(k), ay = ry * Math.sqrt(k);
    if (ax < 0.6 || ay < 0.6) break;
    for (let x = Math.floor(cx - ax) - 1; x <= Math.ceil(cx + ax) + 1; x++)
      for (let y = Math.floor(cy - ay) - 1; y <= Math.ceil(cy + ay) + 1; y++)
        if (((x + 0.5 - cx) / ax) ** 2 + ((y + 0.5 - cy) / ay) ** 2 <= 1.02) d.set(x, y, zz, color);
  }
  // the top colour goes on every exposed top cell (grass on a hill, sand on a beach)
  if (top !== color)
    for (const [k, c] of d.cells) {
      if (c !== color) continue;
      const [x, y, zz] = k.split(",").map(Number);
      const inside = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.05;
      if (inside && !d.cells.has(`${x},${y},${zz + 1}`)) d.cells.set(k, top);
    }
  d.smooth([top], true, 0);
  zone(d, g, op.label ?? "Ground", Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(cx + rx), Math.ceil(cy + ry));
}

// ---------------- ship ----------------

/** A brick-built sailing ship, 7 wide and 18 long, bow pointing along `facing`, with a stern castle and two sails. */
function ship(d: Design, op: Extract<SceneOp, { op: "ship" }>, g: string) {
  const W = 7, L = 18;
  const f = new Frame3(op.x, op.y, W, 0, L - 1, op.facing);
  const hull = op.hull, trim = op.trim ?? "dark brown", deck = op.deck ?? "tan";
  const sail = op.sail ?? "white", mark = op.mark ?? (sail === "black" ? "white" : "black");
  const put = (u: number, v: number, zz: number, c: string) => {
    const [x, y] = f.pt(u, v);
    d.set(x, y, zz, c);
  };
  const has = (u: number, v: number, zz: number) => {
    const [x, y] = f.pt(u, v);
    return d.cells.has(`${x},${y},${zz}`);
  };
  // hull outline per row along the ship (u range), bow tapering at the front
  const span = (v: number): [number, number] | null => {
    if (v < 0 || v > 17) return null;
    if (v === 17) return [2, 4];
    if (v === 16) return [1, 5];
    if (v === 0) return [1, 5];
    return [0, 6];
  };
  // keel
  for (let v = 1; v <= 16; v++) for (let u = 1; u <= 5; u++) put(u, v, 0, trim);
  for (let u = 2; u <= 4; u++) put(u, 17, 0, trim);
  // hull sides and deck
  for (let zz = 1; zz <= 2; zz++)
    for (let v = 0; v < L; v++) {
      const s = span(v);
      if (!s) continue;
      for (let u = s[0]; u <= s[1]; u++) put(u, v, zz, zz === 2 && u > s[0] && u < s[1] && v > 0 && v < 16 ? deck : hull);
    }
  // gun ports
  for (const v of [6, 9, 12]) {
    put(0, v, 2, "black");
    put(6, v, 2, "black");
  }
  // gunwale rim around the main deck
  for (let v = 4; v < L; v++) {
    const s = span(v)!;
    put(s[0], v, 3, trim);
    put(s[1], v, 3, trim);
    if (v >= 16) for (let u = s[0]; u <= s[1]; u++) put(u, v, 3, trim);
  }
  // stern castle
  for (let zz = 3; zz <= 4; zz++) for (let v = 0; v <= 4; v++) for (let u = span(v)![0]; u <= span(v)![1]; u++) put(u, v, zz, zz === 4 && u > 0 && u < 6 && v > 0 && v < 4 ? deck : hull);
  for (let v = 0; v <= 4; v++) {
    put(span(v)![0], v, 5, trim);
    put(span(v)![1], v, 5, trim);
  }
  for (let u = 1; u <= 5; u += 2) put(u, 0, 5, trim);
  for (let u = 1; u <= 5; u += 2) put(u, 4, 5, trim);
  // mast, yards and sails (mast at v = 10, sails hang just in front of it)
  const MV = 10, MU = 3;
  for (let zz = 3; zz <= 19; zz++) put(MU, MV, zz, "dark brown");
  for (let u = 0; u <= 6; u++) for (const v of [MV, MV + 1]) put(u, v, 14, "dark brown");
  for (let u = 1; u <= 5; u++) for (const v of [MV, MV + 1]) put(u, v, 19, "dark brown");
  for (let zz = 8; zz <= 13; zz++) for (let u = 0; u <= 6; u++) put(u, MV + 1, zz, sail);
  for (let zz = 15; zz <= 18; zz++) for (let u = 1; u <= 5; u++) put(u, MV + 1, zz, sail);
  // a mark on the main sail: a cross of crossbones
  for (const [u, zz] of [[2, 12], [4, 12], [3, 11], [2, 10], [4, 10]]) put(u, MV + 1, zz, mark);
  // the mast top flag
  {
    const [x, y] = f.pt(MU, MV);
    d.extras.push({ t: "flag", x, y, z: -1, r: f.r, c: op.flag ?? "black", g });
  }
  // a lantern on the stern
  {
    const [x, y] = f.pt(3, 1);
    if (!has(3, 1, 5)) d.extras.push({ t: "lamp", x, y, z: -1, r: f.r, c: "trans yellow", g });
  }
  // stern windows
  {
    const [wx0, , wy0] = f.box(2, 3, 0, 0);
    opening(d, "window", wx0, wy0, 1, f.dir("-y"), trim, "trans yellow", g);
  }
  const [bx0, bx1, by0, by1] = f.box(0, W - 1, 0, L - 1);
  zone(d, g, op.label ?? "Ship", bx0, by0, bx1, by1);
}
