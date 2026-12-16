/**
 * Placed parts ("extras"): everything that is not a plain brick or slope in the stud grid.
 * Minifigures, plants, windows and doors, crystals and spell effects, dragon wings, flames.
 *
 * Each extra sits on studs (or in a wall opening) at a stud position and a height in plates,
 * turned in quarter turns. Its kind decides its footprint, its real parts (for the parts list,
 * prices and the LDraw file) and its 3D shape.
 *
 * Part numbers are the common BrickLink/LDraw design ids as far as I know them (no live catalog
 * was reachable when this was written); minifigure torsos and printed parts use generic ids and
 * the print is chosen when the kit is picked.
 */
import { z } from "zod";
import { COLOR_NAMES, isColor } from "./catalog";
import { LIBRARY, LIBRARY_BY_ID, type LibCat } from "./library";
import PART_INDEX from "./part-index.json";
import { asmParts, dragonAssembly, drawAsm, type DragonColors } from "./asm";
import { MONSTER_DEFAULTS, MONSTER_FOOTPRINT, MONSTER_PLATES, monsterAssembly, type MonsterColors } from "./creature";
import { H, MeshBuilder, PLATE, RX, RY, RZ, T, chain, type M, type V3 } from "./mesh";

const color = z.enum(COLOR_NAMES as [string, ...string[]]);

export const HATS = ["none", "wizard", "hood", "helmet", "crown", "hair", "long hair", "pirate", "space", "cap", "witch", "hard hat", "fire helmet", "police hat", "chef hat"] as const;
export const HOLDS = ["none", "wand", "staff", "sword", "sword and shield", "spear", "torch", "bow", "lantern", "book"] as const;
export const POSES = ["stand", "cast", "attack", "wave"] as const;

/** Every hair piece and hat in the parts library, by part id (a figure may wear any of them). */
export const HEAD_PARTS = LIBRARY.filter((p) => p.cat === "hair" || p.cat === "headgear").filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i);
const HEAD_IDS = HEAD_PARTS.map((p) => p.id) as [string, ...string[]];

export const FigSchema = z.object({
  skin: color.optional(),
  torso: color,
  trim: color.optional(),
  legs: color,
  hat: z.enum(HATS).optional(),
  /** A hair piece or hat from the parts library by part id; wins over `hat`. */
  hair: z.enum(HEAD_IDS).optional(),
  hatColor: color.optional(),
  cape: color.optional(),
  beard: color.optional(),
  hold: z.enum(HOLDS).optional(),
  holdColor: color.optional(),
  magic: color.optional(),
  pose: z.enum(POSES).optional(),
});
export type Fig = z.infer<typeof FigSchema>;

export const EXTRA_KINDS = [
  "minifig",
  "window", "window tall", "door",
  "pine tree", "round tree", "palm tree", "bush", "flowers", "mushroom",
  "lamp", "torch stand", "crystal", "crystal cluster", "spell orb", "spell bolt", "flame", "campfire",
  "barrel", "chest", "flag", "fence", "cauldron", "rock",
  "wing", "cone", "eye", "fire breath", "path tile", "dragon",
  "tile", "dot", "goal", "floodlight", "ball", "wheel", "windscreen", "seat", "steering wheel", "headlight",
  "rotor", "traffic light", "bench", "antenna", "rock pile",
  "plate", "grass", "round plate", "cheese", "monster", "part",
] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];

export interface Extra {
  t: ExtraKind;
  /** Min corner of the footprint after turning, in studs. */
  x: number;
  y: number;
  /** Bottom, in plates above the ground (3 plates = 1 brick). */
  z: number;
  /** Quarter turns: 0 faces +y (towards the viewer), 1 faces +x, 2 faces -y, 3 faces -x. */
  r: number;
  c?: string;
  c2?: string;
  fig?: Fig;
  /** Size or side parameter (wing: 1 = right, -1 = left; flame: count). */
  n?: number;
  /** Sub-assembly this part belongs to (for instruction steps). */
  g?: string;
  /** Held by a side stud or clip instead of sitting on studs (skip the support check). */
  side?: boolean;
  /** Colours of a brick-built dragon. */
  dragon?: DragonColors;
  /** Kind and colours of a brick-built creature (ogre, troll, robot...). */
  monster?: MonsterColors;
  /** Optional garnish (window-box flowers, a lamp by the door): left out first when a kit runs over its size budget. */
  opt?: boolean;
  /** Kind "part": any part from the parts library, by part id. */
  p?: string;
}

export interface ExtraPart {
  part: string;
  name: string;
  color: string;
  qty: number;
}

interface Def {
  /** Footprint before turning [w along x, d along z(local)], in studs. */
  fp: (e: Extra) => [number, number];
  /** Height in plates (for stacking checks and fitting). */
  plates: (e: Extra) => number;
  parts: (e: Extra) => ExtraPart[];
  draw: (mb: MeshBuilder, e: Extra) => void;
  /** Sits inside a wall opening rather than on top of something. */
  insert?: boolean;
  /** Has studs on top (other parts can sit on it). */
  studTop?: boolean;
  label: string;
}

const col = (c: string | undefined, d: string) => (c && isColor(c) ? c : d);
const P = (part: string, name: string, color: string, qty = 1): ExtraPart => ({ part, name, color, qty });

/** Tapered limb from a to b. */
function limb(mb: MeshBuilder, color: string, a: V3, b: V3, r0: number, r1: number, seg = 10) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  if (len < 1e-6) return;
  // rotate +Y onto d
  const yaw = Math.atan2(d[0], d[2]);
  const pitch = Math.acos(Math.max(-1, Math.min(1, d[1] / len)));
  mb.with(chain(T(a[0], a[1], a[2]), RY(yaw), RX(pitch)), () => mb.frustum(color, 0, 0, 0, r0, r1, len, seg));
}

// ---------------- minifigure ----------------

function drawFig(mb: MeshBuilder, f: Fig) {
  const skin = col(f.skin, "yellow");
  const torso = col(f.torso, "blue");
  const legs = col(f.legs, "blue");
  const pose = f.pose ?? "stand";
  // legs and hips
  for (const [x0, x1] of [[0.06, 0.96], [1.04, 1.94]]) {
    mb.box(legs, x0, 0.32, 0.08, x1, 1.2, 0.92);
    mb.box(legs, x0, 0, 0.04, x1, 0.32, 1.02);
  }
  mb.box(legs, 0.06, 1.2, 0.1, 1.94, 1.42, 0.9);
  // torso (trapezoid)
  const yb = 1.42, yt = 3.0;
  const B: [number, number, number, number] = [0.02, 1.98, 0.08, 0.92];
  const Tt: [number, number, number, number] = [0.36, 1.64, 0.14, 0.86];
  const q = (a: V3, b: V3, c: V3, d: V3) => mb.quad(torso, a, b, c, d);
  q([B[0], yb, B[3]], [B[1], yb, B[3]], [Tt[1], yt, Tt[3]], [Tt[0], yt, Tt[3]]);
  q([B[1], yb, B[2]], [B[0], yb, B[2]], [Tt[0], yt, Tt[2]], [Tt[1], yt, Tt[2]]);
  q([B[0], yb, B[2]], [B[0], yb, B[3]], [Tt[0], yt, Tt[3]], [Tt[0], yt, Tt[2]]);
  q([B[1], yb, B[3]], [B[1], yb, B[2]], [Tt[1], yt, Tt[2]], [Tt[1], yt, Tt[3]]);
  q([Tt[0], yt, Tt[3]], [Tt[1], yt, Tt[3]], [Tt[1], yt, Tt[2]], [Tt[0], yt, Tt[2]]);
  if (f.trim && isColor(f.trim)) {
    // print: a robe opening / jacket trim down the front and a belt
    const zf = 0.93;
    mb.quad(f.trim, [0.86, yb + 0.02, zf], [1.14, yb + 0.02, zf], [1.1, yt - 0.25, zf - 0.06], [0.9, yt - 0.25, zf - 0.06]);
    mb.quad(f.trim, [0.03, yb + 0.12, zf], [1.97, yb + 0.12, zf], [1.95, yb + 0.3, zf - 0.01], [0.05, yb + 0.3, zf - 0.01]);
  }
  if (f.cape && isColor(f.cape)) {
    const c = f.cape;
    mb.quad(c, [0.4, 2.95, 0.06], [1.6, 2.95, 0.06], [2.25, 0.5, -0.3], [-0.25, 0.5, -0.3]);
    mb.quad(c, [0.4, 2.95, 0.02], [-0.25, 0.5, -0.34], [2.25, 0.5, -0.34], [1.6, 2.95, 0.02]);
  }
  // arms and hands
  const shoulderL: V3 = [0.32, 2.8, 0.5], shoulderR: V3 = [1.68, 2.8, 0.5];
  let wristL: V3 = [-0.12, 1.85, 0.95], wristR: V3 = [2.12, 1.85, 0.95];
  if (pose === "cast") wristR = [2.05, 3.35, 1.45];
  if (pose === "attack") wristR = [2.15, 3.6, 0.95];
  if (pose === "wave") wristL = [-0.35, 3.6, 0.7];
  limb(mb, torso, shoulderL, wristL, 0.26, 0.2);
  limb(mb, torso, shoulderR, wristR, 0.26, 0.2);
  const hand = (w: V3) => mb.cyl(skin, w[0], w[1] - 0.16, w[2] + 0.05, 0.17, 0.32, 10);
  hand(wristL);
  hand(wristR);
  // neck and head
  mb.cyl(skin, 1, 3.0, 0.5, 0.26, 0.16, 10);
  mb.frustum(skin, 1, 3.16, 0.5, 0.46, 0.56, 0.12, 18, [true, false]);
  mb.cyl(skin, 1, 3.28, 0.5, 0.56, 0.95, 18, [false, false]);
  mb.frustum(skin, 1, 4.23, 0.5, 0.56, 0.46, 0.12, 18, [false, true]);
  // face
  const fz = 0.5 + 0.565;
  for (const ex of [0.8, 1.2]) mb.box("black", ex - 0.05, 3.85, fz - 0.04, ex + 0.05, 4.0, fz + 0.01);
  for (let i = 0; i < 5; i++) {
    const a = -0.6 + (i / 4) * 1.2;
    const mx = 1 + Math.sin(a) * 0.22, my = 3.58 - Math.cos(a) * 0.08;
    mb.box("black", mx - 0.035, my - 0.025, fz - 0.06 + Math.abs(a) * 0.04, mx + 0.035, my + 0.025, fz + 0.005);
  }
  if (f.beard && isColor(f.beard)) {
    const b = f.beard;
    mb.quad(b, [0.62, 3.6, 1.02], [1.38, 3.6, 1.02], [1.22, 2.25, 1.0], [0.78, 2.25, 1.0]);
    mb.quad(b, [0.62, 3.6, 1.02], [0.78, 2.25, 1.0], [0.8, 2.3, 0.86], [0.6, 3.6, 0.9]);
    mb.quad(b, [1.38, 3.6, 1.02], [1.4, 3.6, 0.9], [1.2, 2.3, 0.86], [1.22, 2.25, 1.0]);
  }
  // headgear
  const hat = f.hat ?? "none";
  const hc = col(f.hatColor, hat === "helmet" ? "flat silver" : hat === "crown" ? "pearl gold" : hat === "space" || hat === "fire helmet" || hat === "chef hat" ? "white" : hat === "hard hat" ? "yellow" : hat === "police hat" ? "black" : hat === "wizard" || hat === "witch" ? "dark purple" : "reddish brown");
  switch (hat) {
    case "none":
      mb.cyl(skin, 1, 4.35, 0.5, 0.3, 0.17, 12);
      break;
    case "wizard":
    case "witch":
      mb.frustum(hc, 1, 4.1, 0.5, hat === "witch" ? 1.05 : 0.92, hat === "witch" ? 1.0 : 0.88, 0.1, 22);
      mb.frustum(hc, 1, 4.2, 0.5, 0.6, 0.3, 1.05, 18, [false, false]);
      limb(mb, hc, [1, 5.25, 0.5], [1, 5.85, 0.15], 0.3, 0.02, 12);
      break;
    case "hood":
      mb.frustum(hc, 1, 3.25, 0.42, 0.66, 0.64, 1.05, 18, [false, false]);
      mb.ellipsoid(hc, [1, 4.3, 0.42], [0.64, 0.42, 0.64], 16, 6);
      mb.box(hc, 0.5, 2.9, -0.05, 1.5, 3.4, 0.35);
      break;
    case "helmet":
      mb.cyl(hc, 1, 3.55, 0.5, 0.62, 0.75, 18, [false, false]);
      mb.ellipsoid(hc, [1, 4.3, 0.5], [0.62, 0.32, 0.62], 16, 6);
      mb.box(hc, 0.94, 3.4, 1.05, 1.06, 4.15, 1.14);
      break;
    case "crown":
      mb.cyl(hc, 1, 4.2, 0.5, 0.6, 0.25, 18, [false, false]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        mb.frustum(hc, 1 + Math.cos(a) * 0.52, 4.45, 0.5 + Math.sin(a) * 0.52, 0.11, 0, 0.28, 6);
      }
      break;
    case "hair":
    case "long hair":
      mb.ellipsoid(hc, [1, 4.2, 0.44], [0.62, 0.36, 0.64], 16, 7);
      mb.box(hc, 0.45, 3.3, -0.08, 1.55, 4.2, 0.35);
      if (hat === "long hair") mb.box(hc, 0.4, 2.45, -0.1, 1.6, 3.4, 0.3);
      break;
    case "pirate":
      mb.ellipsoid(hc, [1, 4.35, 0.5], [1.05, 0.32, 0.5], 18, 6);
      break;
    case "space":
      mb.ellipsoid(hc, [1, 3.85, 0.45], [0.72, 0.78, 0.72], 18, 9);
      mb.ellipsoid("trans clear", [1, 3.8, 0.75], [0.55, 0.5, 0.5], 14, 7);
      break;
    case "cap":
      mb.ellipsoid(hc, [1, 4.22, 0.5], [0.6, 0.3, 0.6], 16, 6);
      mb.box(hc, 0.55, 4.2, 0.9, 1.45, 4.28, 1.45);
      break;
    case "hard hat":
    case "fire helmet":
      mb.ellipsoid(hc, [1, 4.15, 0.5], [0.66, 0.5, 0.66], 16, 7);
      mb.cyl(hc, 1, 4.05, 0.5, hat === "fire helmet" ? 0.82 : 0.74, 0.08, 18);
      if (hat === "fire helmet") mb.box(hc, 0.4, 3.4, -0.25, 1.6, 4.1, 0.0);
      else mb.box(hc, 0.95, 4.3, 0.0, 1.05, 4.62, 1.0);
      break;
    case "police hat":
      mb.cyl(hc, 1, 4.1, 0.5, 0.6, 0.35, 18);
      mb.cyl(hc, 1, 4.45, 0.5, 0.7, 0.12, 18);
      mb.box("black", 0.6, 4.08, 0.85, 1.4, 4.14, 1.3);
      break;
    case "chef hat":
      mb.cyl(hc, 1, 4.1, 0.5, 0.58, 0.45, 18);
      mb.ellipsoid(hc, [1, 4.85, 0.5], [0.72, 0.45, 0.72], 16, 7);
      break;
  }
  // held items
  const hold = f.hold ?? "none";
  const hcol = f.holdColor && isColor(f.holdColor) ? f.holdColor : null;
  const grip: V3 = [wristR[0], wristR[1], wristR[2] + 0.05];
  const magic = f.magic && isColor(f.magic) ? f.magic : null;
  const orb = (p: V3, r: number, c: string) => {
    const was = mb.glow;
    mb.glow = true;
    mb.ellipsoid(c, p, [r, r, r], 12, 7);
    mb.glow = was;
  };
  switch (hold) {
    case "wand": {
      const tip: V3 = pose === "cast" ? [grip[0] + 0.1, grip[1] + 0.55, grip[2] + 0.75] : [grip[0], grip[1] + 0.85, grip[2] + 0.2];
      limb(mb, hcol ?? "reddish brown", [grip[0] - (tip[0] - grip[0]) * 0.25, grip[1] - (tip[1] - grip[1]) * 0.25, grip[2] - (tip[2] - grip[2]) * 0.25], tip, 0.06, 0.045, 8);
      if (magic) {
        orb(tip, 0.22, magic);
        if (pose === "cast") {
          const was = mb.glow;
          mb.glow = true;
          for (let i = 1; i <= 3; i++) mb.ellipsoid(magic, [tip[0] + 0.05 * i, tip[1] + 0.2 * i, tip[2] + 0.45 * i], [0.12 - i * 0.02, 0.12 - i * 0.02, 0.12 - i * 0.02], 8, 5);
          mb.glow = was;
        }
      }
      break;
    }
    case "staff": {
      const top: V3 = [grip[0] + 0.05, 4.6, grip[2]];
      limb(mb, hcol ?? "reddish brown", [grip[0] - 0.05, 0.05, grip[2]], top, 0.08, 0.08, 8);
      orb([top[0], top[1] + 0.22, top[2]], 0.28, magic ?? "trans light blue");
      break;
    }
    case "sword":
    case "sword and shield": {
      const up = pose === "attack" ? [0.15, 1, 0.25] : [0, 1, 0.55];
      const n = Math.hypot(up[0], up[1], up[2]);
      const u: V3 = [up[0] / n, up[1] / n, up[2] / n];
      limb(mb, "black", [grip[0] - u[0] * 0.3, grip[1] - u[1] * 0.3, grip[2] - u[2] * 0.3], [grip[0] + u[0] * 0.25, grip[1] + u[1] * 0.25, grip[2] + u[2] * 0.25], 0.07, 0.07, 8);
      limb(mb, hcol ?? "flat silver", [grip[0] + u[0] * 0.25, grip[1] + u[1] * 0.25, grip[2] + u[2] * 0.25], [grip[0] + u[0] * 1.9, grip[1] + u[1] * 1.9, grip[2] + u[2] * 1.9], 0.11, 0.02, 4);
      mb.with(T(grip[0] + u[0] * 0.25, grip[1] + u[1] * 0.25, grip[2] + u[2] * 0.25), () => mb.box("pearl gold", -0.28, -0.05, -0.08, 0.28, 0.05, 0.08));
      if (hold === "sword and shield") {
        const sc = col(f.trim, "blue");
        mb.with(chain(T(wristL[0] - 0.12, wristL[1] - 0.2, wristL[2] + 0.1), RY(-Math.PI / 2)), () => {
          mb.prism(sc, [[-0.55, 0.65], [0.55, 0.65], [0.5, -0.2], [0, -0.75], [-0.5, -0.2]].map(([a, b]) => [a, b] as [number, number]), -0.06, 0.12);
        });
      }
      break;
    }
    case "spear":
      limb(mb, hcol ?? "reddish brown", [grip[0], 0.1, grip[2]], [grip[0], 4.9, grip[2]], 0.06, 0.06, 8);
      mb.frustum("flat silver", grip[0], 4.9, grip[2], 0.15, 0, 0.55, 6);
      break;
    case "torch": {
      limb(mb, hcol ?? "reddish brown", [grip[0], grip[1] - 0.3, grip[2]], [grip[0], grip[1] + 0.8, grip[2] + 0.1], 0.1, 0.13, 8);
      orb([grip[0], grip[1] + 1.05, grip[2] + 0.1], 0.2, "trans orange");
      break;
    }
    case "lantern":
      mb.box("black", grip[0] - 0.2, grip[1] - 0.75, grip[2] - 0.2, grip[0] + 0.2, grip[1] - 0.15, grip[2] + 0.2);
      orb([grip[0], grip[1] - 0.45, grip[2] + 0.22], 0.14, "trans yellow");
      break;
    case "book":
      mb.box(hcol ?? "dark red", grip[0] - 0.35, grip[1] - 0.1, grip[2] - 0.05, grip[0] + 0.35, grip[1] + 0.02, grip[2] + 0.5);
      break;
    case "bow":
      limb(mb, hcol ?? "reddish brown", [wristL[0], wristL[1] - 0.9, wristL[2] + 0.2], [wristL[0], wristL[1] + 0.9, wristL[2] + 0.2], 0.05, 0.05, 6);
      break;
  }
}

function figParts(f: Fig): ExtraPart[] {
  const skin = col(f.skin, "yellow");
  const out: ExtraPart[] = [
    P("3626c", "Minifigure Head", skin),
    P("973c01", "Minifigure Torso with Arms and Hands", col(f.torso, "blue")),
    P("970c00", "Minifigure Hips and Legs", col(f.legs, "blue")),
  ];
  const hat = f.hat ?? "none";
  const hc = (d: string) => col(f.hatColor, d);
  const HAT: Partial<Record<(typeof HATS)[number], ExtraPart>> = {
    wizard: P("6131", "Minifigure Wizard Hat", hc("dark purple")),
    witch: P("6131", "Minifigure Wizard Hat", hc("black")),
    hood: P("30381", "Minifigure Hood", hc("dark green")),
    helmet: P("3844", "Minifigure Castle Helmet", hc("flat silver")),
    crown: P("71015", "Minifigure Crown", hc("pearl gold")),
    hair: P("3901", "Minifigure Hair Short", hc("reddish brown")),
    "long hair": P("40251", "Minifigure Hair Long", hc("reddish brown")),
    pirate: P("2544", "Minifigure Pirate Tricorne Hat", hc("black")),
    space: P("3842b", "Minifigure Classic Space Helmet", hc("white")),
    cap: P("4485", "Minifigure Cap", hc("red")),
    "hard hat": P("3833", "Minifigure Construction Helmet", hc("yellow")),
    "fire helmet": P("3834", "Minifigure Fire Helmet", hc("white")),
    "police hat": P("3624", "Minifigure Police Hat", hc("black")),
    "chef hat": P("3898", "Minifigure Cook's Hat", hc("white")),
  };
  const head = f.hair ? LIBRARY_BY_ID[f.hair] : undefined;
  if (head) out.push(P(head.id, head.title.replace(/^Minifig /, "Minifigure ").replace(/\s+/g, " "), hc(hat !== "none" && HAT[hat] ? HAT[hat]!.color : "reddish brown")));
  else if (HAT[hat]) out.push(HAT[hat]!);
  if (f.cape && isColor(f.cape)) out.push(P("4524", "Minifigure Cape", f.cape));
  if (f.beard && isColor(f.beard)) out.push(P("6132", "Minifigure Beard", f.beard));
  const hcol = (d: string) => col(f.holdColor, d);
  switch (f.hold ?? "none") {
    case "wand":
      out.push(P("6124", "Minifigure Magic Wand", hcol("reddish brown")));
      if (f.magic && isColor(f.magic)) out.push(P("4073", "Plate Round 1 x 1", f.magic));
      break;
    case "staff":
      out.push(P("30374", "Bar 4L (Lightsaber Blade)", hcol("reddish brown")), P("30153", "Rock 1 x 1 Gem Facetted", col(f.magic, "trans light blue")));
      break;
    case "sword":
      out.push(P("3847", "Minifigure Sword", hcol("flat silver")));
      break;
    case "sword and shield":
      out.push(P("3847", "Minifigure Sword", hcol("flat silver")), P("3846", "Minifigure Shield Triangular", col(f.trim, "blue")));
      break;
    case "spear":
      out.push(P("4497", "Minifigure Spear", hcol("reddish brown")));
      break;
    case "torch":
      out.push(P("3959", "Minifigure Torch", hcol("reddish brown")), P("64647", "Flame", "trans orange"));
      break;
    case "lantern":
      out.push(P("37776", "Minifigure Lantern", hcol("black")));
      break;
    case "book":
      out.push(P("33009", "Minifigure Book (Closed)", hcol("dark red")));
      break;
    case "bow":
      out.push(P("4499", "Minifigure Bow", hcol("reddish brown")));
      break;
  }
  return out;
}

// ---------------- helpers for props ----------------

function glowing(mb: MeshBuilder, fn: () => void) {
  const was = mb.glow;
  mb.glow = true;
  fn();
  mb.glow = was;
}

function flameShape(mb: MeshBuilder, cx: number, y: number, cz: number, s: number, outer = "trans orange", inner = "trans yellow") {
  glowing(mb, () => {
    mb.frustum(outer, cx, y, cz, 0.34 * s, 0.28 * s, 0.25 * s, 10, [true, false]);
    mb.frustum(outer, cx, y + 0.25 * s, cz, 0.28 * s, 0, 0.75 * s, 10, [false, false]);
    mb.frustum(inner, cx + 0.05 * s, y + 0.1 * s, cz + 0.05 * s, 0.18 * s, 0, 0.5 * s, 8, [false, false]);
  });
}

function crystalShape(mb: MeshBuilder, cx: number, y: number, cz: number, c: string, s = 1, tilt = 0) {
  glowing(mb, () =>
    mb.with(chain(T(cx, y, cz), RZ(tilt)), () => {
      mb.frustum(c, 0, 0, 0, 0.18 * s, 0.3 * s, 0.25 * s, 6, [true, false]);
      mb.frustum(c, 0, 0.25 * s, 0, 0.3 * s, 0.3 * s, 0.45 * s, 6, [false, false]);
      mb.frustum(c, 0, 0.7 * s, 0, 0.3 * s, 0, 0.4 * s, 6, [false, false]);
    }),
  );
}

const roundPlate = (mb: MeshBuilder, c: string, cx: number, y: number, cz: number) => {
  mb.cyl(c, cx, y, cz, 0.48, PLATE, 14);
  mb.stud(c, cx, y + PLATE, cz);
};


// ---------------- helpers for the newer parts ----------------

const TILE_LENS = [1, 2, 3, 4, 6, 8] as const;
function tileLen(n?: number) {
  const v = Math.max(1, Math.round(n ?? 2));
  let best = 1;
  for (const l of TILE_LENS) if (l <= v) best = l;
  return best;
}
const TILE_PART: Record<number, (c: string) => ExtraPart> = {
  1: (c) => P("3070b", "Tile 1 x 1", c),
  2: (c) => P("3069b", "Tile 1 x 2", c),
  3: (c) => P("63864", "Tile 1 x 3", c),
  4: (c) => P("2431", "Tile 1 x 4", c),
  6: (c) => P("6636", "Tile 1 x 6", c),
  8: (c) => P("4162", "Tile 1 x 8", c),
};
/** Plates: n = width * 100 + length (width <= length). */
const PLATE_PART: Record<string, [string, string]> = {
  "1x1": ["3024", "Plate 1 x 1"], "1x2": ["3023", "Plate 1 x 2"], "1x3": ["3623", "Plate 1 x 3"], "1x4": ["3710", "Plate 1 x 4"],
  "1x6": ["3666", "Plate 1 x 6"], "1x8": ["3460", "Plate 1 x 8"], "2x2": ["3022", "Plate 2 x 2"], "2x3": ["3021", "Plate 2 x 3"],
  "2x4": ["3020", "Plate 2 x 4"], "2x6": ["3795", "Plate 2 x 6"], "2x8": ["3034", "Plate 2 x 8"], "4x4": ["3031", "Plate 4 x 4"],
  "4x6": ["3032", "Plate 4 x 6"], "4x8": ["3035", "Plate 4 x 8"],
};
export const PLATE_PART_ID = (e: Extra) => { const [w, l] = plateWL(e); return PLATE_PART[`${w}x${l}`][0]; };
export const TILE_PART_ID = (e: Extra) => TILE_PART[tileLen(e.n)]("white").part;
export const PLATE_SIZES = Object.keys(PLATE_PART).map((k) => k.split("x").map(Number) as [number, number]);
const plateWL = (e: Extra): [number, number] => {
  const n = e.n ?? 101;
  const w = Math.floor(n / 100), l = n % 100;
  return PLATE_PART[`${w}x${l}`] ? [w, l] : [1, 1];
};
const floodH = (e: Extra) => Math.max(3, Math.min(10, e.n ?? 6));

// ---------------- definitions ----------------

/** Library parts a designer may place on their own (scenery, plants, animals, props, details). */
export const PLACEABLE_CATS: LibCat[] = ["plant", "nature", "animal", "special", "round", "arch", "window", "panel", "texture", "fence", "slope", "tile", "plate"];
export const PLACEABLE_PARTS = LIBRARY.filter((p) => PLACEABLE_CATS.includes(p.cat)).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i);
const PART_DEFAULT: Partial<Record<LibCat, string>> = { plant: "green", nature: "dark gray", animal: "reddish brown", special: "reddish brown", window: "white" };
const libBox = (id?: string) => {
  const lp = id ? LIBRARY_BY_ID[id] : undefined;
  const bb = lp ? (PART_INDEX as Record<string, { bbox: number[] }>)[lp.ldraw]?.bbox : undefined;
  return { lp, bb };
};
const span = (a: number, b: number, unit: number) => Math.max(1, Math.ceil((b - a - 2) / unit));

const DEFS: Record<ExtraKind, Def> = {
  // any part from the library, sized by its real shape
  part: {
    label: "part",
    fp: (e) => {
      const { bb } = libBox(e.p);
      return bb ? [span(bb[0], bb[3], 20), span(bb[2], bb[5], 20)] : [1, 1];
    },
    plates: (e) => {
      const { bb } = libBox(e.p);
      return bb ? span(bb[1], bb[4], 8) : 3;
    },
    parts: (e) => {
      const { lp } = libBox(e.p);
      return lp ? [P(lp.id, lp.title.replace(/\s+/g, " "), col(e.c, PART_DEFAULT[lp.cat] ?? "light gray"))] : [];
    },
    draw: (mb, e) => {
      const { lp, bb } = libBox(e.p);
      const c = col(e.c, (lp && PART_DEFAULT[lp.cat]) ?? "light gray");
      if (!bb) return mb.box(c, 0.1, 0, 0.1, 0.9, H, 0.9);
      const w = (bb[3] - bb[0]) / 20, d = (bb[5] - bb[2]) / 20, h = (bb[4] - bb[1]) / 20;
      const [fw, fd] = [span(bb[0], bb[3], 20), span(bb[2], bb[5], 20)];
      mb.box(c, (fw - w) / 2, 0, (fd - d) / 2, (fw + w) / 2, h, (fd + d) / 2);
    },
  },
  minifig: {
    label: "minifigure",
    fp: () => [2, 1],
    plates: () => 11,
    parts: (e) => figParts(e.fig ?? { torso: "blue", legs: "blue" }),
    draw: (mb, e) => drawFig(mb, e.fig ?? { torso: "blue", legs: "blue" }),
  },
  window: {
    label: "window",
    insert: true,
    studTop: true,
    fp: () => [2, 1],
    plates: () => 6,
    parts: (e) => [P("60592", "Window 1 x 2 x 2 Flat Front", col(e.c, "white")), P("60601", "Glass for Window 1 x 2 x 2 Flat Front", col(e.c2, "trans light blue"))],
    draw: (mb, e) => windowShape(mb, col(e.c, "white"), col(e.c2, "trans light blue"), 2, 2 * H),
  },
  "window tall": {
    label: "window",
    insert: true,
    studTop: true,
    fp: () => [2, 1],
    plates: () => 9,
    parts: (e) => [P("60593", "Window 1 x 2 x 3 Flat Front", col(e.c, "white")), P("60602", "Glass for Window 1 x 2 x 3 Flat Front", col(e.c2, "trans light blue"))],
    draw: (mb, e) => windowShape(mb, col(e.c, "white"), col(e.c2, "trans light blue"), 2, 3 * H, true),
  },
  door: {
    label: "door",
    insert: true,
    studTop: true,
    fp: () => [4, 1],
    plates: () => 18,
    parts: (e) => [P("60596", "Door Frame 1 x 4 x 6", col(e.c, "white")), P("60616", "Door 1 x 4 x 6 Smooth with Handle", col(e.c2, "reddish brown"))],
    draw: (mb, e) => {
      const fc = col(e.c, "white"), dc = col(e.c2, "reddish brown");
      const h = 6 * H;
      mb.box(fc, 0, 0, 0.2, 0.3, h, 0.8);
      mb.box(fc, 3.7, 0, 0.2, 4, h, 0.8);
      mb.box(fc, 0, h - 0.3, 0.2, 4, h, 0.8);
      mb.studs(fc, 0, h, 0, 4, 1);
      mb.box(fc, 0, 0, 0, 4, 0.12, 1);
      mb.box(dc, 0.32, 0.12, 0.35, 3.68, h - 0.32, 0.6);
      for (const yy of [1.2, 3.4]) mb.box(dc, 0.6, yy, 0.6, 3.4, yy + 1.6, 0.68);
      mb.cyl("pearl gold", 3.1, h / 2 - 0.2, 0.7, 0.14, 0.3, 8);
    },
  },
  "pine tree": {
    label: "tree",
    fp: () => [4, 4],
    plates: () => 20,
    parts: (e) => [P("3471", "Plant Tree Pine Large 4 x 4 x 6 2/3", col(e.c, "green"))],
    draw: (mb, e) => {
      const c = col(e.c, "green");
      mb.cyl("reddish brown", 2, 0, 2, 0.45, 1.2, 10);
      for (let i = 0; i < 4; i++) mb.frustum(c, 2, 0.9 + i * 1.55, 2, 2.0 - i * 0.38, 0.35, 2.2, 14);
    },
  },
  "round tree": {
    label: "tree",
    fp: () => [2, 2],
    plates: () => 21,
    // the classic oval tree element on a round 2x2 trunk brick
    parts: (e) => [P("3941", "Brick Round 2 x 2", "reddish brown", 1), P("3470", "Plant Tree Oval 4 x 4 x 6", col(e.c, "bright green"), 1)],
    draw: (mb, e) => {
      const c = col(e.c, "bright green");
      const dark = c === "bright green" ? "green" : c === "green" ? "dark green" : c;
      for (let i = 0; i < 2; i++) {
        mb.cyl("reddish brown", 1, i * H, 1, 0.95, H - 0.02, 16);
        mb.stud("reddish brown", 0.5, (i + 1) * H, 0.5);
      }
      const leaf = (col: string, y: number, ang: number, size: number) => {
        // a leaf element: a fan of flat lobes reaching out from the trunk
        for (let l = -2; l <= 2; l++) {
          const a = ang + l * 0.42;
          const r = size * (1 - Math.abs(l) * 0.12);
          mb.ellipsoid(col, [1 + Math.cos(a) * r * 0.85, y + 0.06 * (2 - Math.abs(l)), 1 + Math.sin(a) * r * 0.85], [0.62 * size, 0.13, 0.42 * size], 8, 4);
        }
        mb.ellipsoid(col, [1 + Math.cos(ang) * 0.4, y, 1 + Math.sin(ang) * 0.4], [0.9 * size, 0.16, 0.9 * size], 10, 4);
      };
      leaf(dark, 2 * H + 0.1, 0.3, 2.7);
      leaf(dark, 2 * H + 0.5, 3.4, 2.6);
      leaf(c, 2 * H + 0.9, 1.8, 2.4);
      leaf(c, 2 * H + 1.35, 4.9, 1.9);
      leaf(c, 2 * H + 1.75, 2.6, 1.2);
    },
  },
  "palm tree": {
    label: "palm tree",
    fp: () => [1, 1],
    plates: () => 24,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", "reddish brown", 6), P("2417", "Plant Leaves 6 x 5", col(e.c, "green"), 4)],
    draw: (mb, e) => {
      const c = col(e.c, "green");
      for (let i = 0; i < 6; i++) mb.cyl("reddish brown", 0.5 + Math.sin(i * 0.5) * 0.08, i * H, 0.5, 0.48, H - 0.02, 12);
      for (let k = 0; k < 4; k++) {
        mb.with(chain(T(0.5, 6 * H, 0.5), RY((k * Math.PI) / 2 + 0.3)), () => {
          for (let s = 0; s < 6; s++) {
            const t0 = s / 6, t1 = (s + 1) / 6;
            const y0 = 0.6 * Math.sin(t0 * Math.PI) - 1.2 * t0 * t0, y1 = 0.6 * Math.sin(t1 * Math.PI) - 1.2 * t1 * t1;
            const w0 = 0.9 * Math.sin(t0 * Math.PI) + 0.15, w1 = 0.9 * Math.sin(t1 * Math.PI) + 0.15;
            mb.quad(c, [-w0, y0, t0 * 3], [w0, y0, t0 * 3], [w1, y1, t1 * 3], [-w1, y1, t1 * 3]);
          }
        });
      }
    },
  },
  bush: {
    label: "bush",
    fp: () => [2, 2],
    plates: () => 9,
    parts: (e) => [P("6064", "Plant Bush 2 x 2 x 4", col(e.c, "green"))],
    draw: (mb, e) => {
      const c = col(e.c, "green");
      mb.ellipsoid(c, [1, 1.2, 1], [1.05, 1.25, 1.05], 14, 8);
      mb.ellipsoid(c, [0.8, 2.4, 1.1], [0.7, 0.8, 0.7], 12, 7);
      mb.ellipsoid(c, [1.3, 2.1, 0.8], [0.65, 0.7, 0.6], 12, 7);
    },
  },
  flowers: {
    label: "flower",
    fp: () => [1, 1],
    plates: () => 2,
    parts: (e) => [P("32607", "Plate 1 x 1 Round with 3 Leaves", "bright green"), P("24866", "Plate 1 x 1 with 5 Petals", col(e.c, "red"))],
    draw: (mb, e) => {
      const c = col(e.c, "red");
      mb.cyl("bright green", 0.5, 0, 0.5, 0.42, PLATE, 10);
      for (let l = 0; l < 3; l++) {
        const a = (l / 3) * Math.PI * 2;
        mb.ellipsoid("bright green", [0.5 + Math.cos(a) * 0.45, PLATE * 0.6, 0.5 + Math.sin(a) * 0.45], [0.3, 0.06, 0.18], 6, 3);
      }
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        mb.cyl(c, 0.5 + Math.cos(a) * 0.27, PLATE, 0.5 + Math.sin(a) * 0.27, 0.22, PLATE, 8);
      }
      mb.cyl("yellow", 0.5, PLATE * 2, 0.5, 0.15, 0.12, 8);
    },
  },
  mushroom: {
    label: "mushroom",
    fp: () => [2, 2],
    plates: () => 7,
    parts: (e) => [P("3941", "Brick Round 2 x 2", "white"), P("4740", "Dish 2 x 2 Inverted", col(e.c, "red")), P("98138", "Tile Round 1 x 1", "white", 3)],
    draw: (mb, e) => {
      const c = col(e.c, "red");
      mb.cyl("white", 1, 0, 1, 0.9, H, 16);
      mb.ellipsoid(c, [1, H + 0.15, 1], [1.2, 0.75, 1.2], 16, 8);
      for (const [dx, dz] of [[0.4, 0.3], [-0.4, 0.2], [0, -0.5]]) mb.cyl("white", 1 + dx, H + 0.7, 1 + dz, 0.22, 0.12, 8);
    },
  },
  lamp: {
    label: "lamp post",
    fp: () => [1, 1],
    plates: () => 15,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", col(e.c, "black"), 3), P("3062b", "Brick Round 1 x 1", "trans yellow"), P("4589", "Cone 1 x 1", col(e.c, "black"))],
    draw: (mb, e) => {
      const c = col(e.c, "black");
      for (let i = 0; i < 3; i++) mb.cyl(c, 0.5, i * H, 0.5, i === 0 ? 0.48 : 0.3, H, 12);
      glowing(mb, () => mb.cyl("trans yellow", 0.5, 3 * H, 0.5, 0.48, H, 12));
      mb.frustum(c, 0.5, 4 * H, 0.5, 0.5, 0.1, H, 12);
    },
  },
  "torch stand": {
    label: "torch",
    fp: () => [1, 1],
    plates: () => 10,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", col(e.c, "dark gray"), 2), P("3959", "Minifigure Torch", "reddish brown"), P("64647", "Flame", "trans orange")],
    draw: (mb, e) => {
      const c = col(e.c, "dark gray");
      mb.cyl(c, 0.5, 0, 0.5, 0.48, 2 * H, 12);
      mb.frustum("reddish brown", 0.5, 2 * H, 0.5, 0.16, 0.24, 0.9, 8);
      flameShape(mb, 0.5, 2 * H + 0.85, 0.5, 0.9);
    },
  },
  crystal: {
    label: "crystal",
    fp: () => [1, 1],
    plates: () => 5,
    parts: (e) => [P("4073", "Plate Round 1 x 1", "trans clear"), P("30153", "Rock 1 x 1 Gem Facetted", col(e.c, "trans purple"))],
    draw: (mb, e) => {
      roundPlate(mb, "trans clear", 0.5, 0, 0.5);
      crystalShape(mb, 0.5, PLATE, 0.5, col(e.c, "trans purple"), 1.3);
    },
  },
  "crystal cluster": {
    label: "crystals",
    fp: () => [2, 2],
    plates: () => 6,
    parts: (e) => [P("3022", "Plate 2 x 2", "dark gray"), P("30153", "Rock 1 x 1 Gem Facetted", col(e.c, "trans purple"), 2), P("30153", "Rock 1 x 1 Gem Facetted", col(e.c2, "trans light blue"))],
    draw: (mb, e) => {
      mb.block("dark gray", 0, 0, 0, 2, 2, 1, false);
      crystalShape(mb, 0.6, PLATE, 0.6, col(e.c, "trans purple"), 1.6, 0.15);
      crystalShape(mb, 1.45, PLATE, 0.7, col(e.c2, "trans light blue"), 1.2, -0.3);
      crystalShape(mb, 1.0, PLATE, 1.5, col(e.c, "trans purple"), 1.0, 0.25);
    },
  },
  "spell orb": {
    label: "floating spell",
    fp: () => [1, 1],
    plates: () => 15,
    parts: (e) => [P("85861", "Plate Round 1 x 1 with Open Stud", "trans clear"), P("30374", "Bar 4L (Lightsaber Blade)", "trans clear"), P("30153", "Rock 1 x 1 Gem Facetted", col(e.c, "trans light blue")), P("4073", "Plate Round 1 x 1", col(e.c2 ?? e.c, "trans light blue"), 2)],
    draw: (mb, e) => {
      const c = col(e.c, "trans light blue");
      roundPlate(mb, "trans clear", 0.5, 0, 0.5);
      mb.cyl("trans clear", 0.5, PLATE, 0.5, 0.1, 4, 8);
      glowing(mb, () => {
        mb.ellipsoid(c, [0.5, 4.75, 0.5], [0.55, 0.55, 0.55], 14, 9);
        const c2 = col(e.c2, c);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          mb.ellipsoid(c2, [0.5 + Math.cos(a) * 0.95, 4.75 + Math.sin(a * 2) * 0.25, 0.5 + Math.sin(a) * 0.95], [0.16, 0.16, 0.16], 8, 5);
        }
      });
    },
  },
  "spell bolt": {
    label: "spell",
    fp: () => [1, 1],
    plates: () => 12,
    parts: (e) => [P("85861", "Plate Round 1 x 1 with Open Stud", "trans clear"), P("30374", "Bar 4L (Lightsaber Blade)", "trans clear"), P("59233", "Lightning Bolt", col(e.c, "trans light blue"), 2)],
    draw: (mb, e) => {
      const c = col(e.c, "trans light blue");
      roundPlate(mb, "trans clear", 0.5, 0, 0.5);
      mb.cyl("trans clear", 0.5, PLATE, 0.5, 0.1, 3.2, 8);
      glowing(mb, () => {
        const pts: V3[] = [[0.5, 3.4, 0.5], [0.9, 3.9, 0.7], [0.4, 4.2, 0.9], [1.0, 4.9, 1.1], [0.6, 5.2, 1.4]];
        for (let i = 0; i + 1 < pts.length; i++) limb(mb, c, pts[i], pts[i + 1], 0.13, 0.11, 6);
        const pts2: V3[] = [[0.5, 3.4, 0.5], [0.1, 3.8, 0.2], [0.4, 4.3, -0.1], [-0.1, 4.8, -0.3]];
        for (let i = 0; i + 1 < pts2.length; i++) limb(mb, c, pts2[i], pts2[i + 1], 0.11, 0.09, 6);
      });
    },
  },
  flame: {
    label: "flame",
    fp: () => [1, 1],
    plates: () => 4,
    parts: (e) => [P("64647", "Flame", col(e.c, "trans orange"), Math.max(1, e.n ?? 1))],
    draw: (mb, e) => flameShape(mb, 0.5, 0, 0.5, 1.1, col(e.c, "trans orange")),
  },
  campfire: {
    label: "campfire",
    fp: () => [2, 2],
    plates: () => 5,
    parts: () => [P("4032", "Plate Round 2 x 2", "dark gray"), P("30374", "Bar 4L (Lightsaber Blade)", "reddish brown", 2), P("64647", "Flame", "trans orange", 3)],
    draw: (mb) => {
      mb.cyl("dark gray", 1, 0, 1, 0.98, PLATE, 16);
      limb(mb, "reddish brown", [0.2, PLATE + 0.15, 0.6], [1.8, PLATE + 0.15, 1.4], 0.13, 0.13, 8);
      limb(mb, "reddish brown", [0.2, PLATE + 0.3, 1.4], [1.8, PLATE + 0.3, 0.6], 0.13, 0.13, 8);
      flameShape(mb, 1, PLATE + 0.2, 1, 1.4);
      flameShape(mb, 0.65, PLATE + 0.2, 0.8, 0.9);
      flameShape(mb, 1.35, PLATE + 0.2, 1.25, 1.0);
    },
  },
  barrel: {
    label: "barrel",
    fp: () => [2, 2],
    plates: () => 6,
    parts: (e) => [P("2489", "Barrel 2 x 2 x 2", col(e.c, "reddish brown"))],
    draw: (mb, e) => {
      const c = col(e.c, "reddish brown");
      mb.frustum(c, 1, 0, 1, 0.82, 0.95, 1.2, 16, [true, false]);
      mb.frustum(c, 1, 1.2, 1, 0.95, 0.82, 1.2, 16, [false, true]);
      for (const y of [0.35, 2.05]) mb.cyl("dark gray", 1, y, 1, 0.9, 0.1, 16, [false, false]);
    },
  },
  chest: {
    label: "treasure chest",
    fp: () => [2, 2],
    plates: () => 6,
    parts: (e) => [P("4738a", "Container Treasure Chest Bottom", col(e.c, "reddish brown")), P("4739a", "Container Treasure Chest Lid", col(e.c, "reddish brown")), P("30153", "Rock 1 x 1 Gem Facetted", "trans red"), P("98138", "Tile Round 1 x 1", "pearl gold", 3)],
    draw: (mb, e) => {
      const c = col(e.c, "reddish brown");
      mb.box(c, 0.1, 0, 0.25, 1.9, 1.1, 1.75);
      mb.with(T(1, 1.1, 1), () => {
        for (let s = 0; s < 6; s++) {
          const a0 = (s / 6) * Math.PI, a1 = ((s + 1) / 6) * Math.PI;
          mb.quad(c, [-0.9, Math.sin(a0) * 0.6, Math.cos(a0) * 0.75], [0.9, Math.sin(a0) * 0.6, Math.cos(a0) * 0.75], [0.9, Math.sin(a1) * 0.6, Math.cos(a1) * 0.75], [-0.9, Math.sin(a1) * 0.6, Math.cos(a1) * 0.75]);
        }
      });
      mb.box("pearl gold", 0.85, 0.7, 1.72, 1.15, 1.25, 1.8);
      glowing(mb, () => mb.ellipsoid("trans red", [1, 1.75, 1], [0.2, 0.2, 0.2], 8, 5));
    },
  },
  flag: {
    label: "flag",
    fp: () => [1, 1],
    plates: () => 15,
    parts: (e) => [P("85861", "Plate Round 1 x 1 with Open Stud", "dark gray"), P("30374", "Bar 4L (Lightsaber Blade)", "dark gray"), P("2335", "Flag 2 x 2 Square", col(e.c, "red"))],
    draw: (mb, e) => {
      const c = col(e.c, "red");
      roundPlate(mb, "dark gray", 0.5, 0, 0.5);
      mb.cyl("dark gray", 0.5, PLATE, 0.5, 0.1, 4.4, 8);
      for (let s = 0; s < 4; s++) {
        const a = s / 4, b = (s + 1) / 4;
        const w = (t: number) => Math.sin(t * Math.PI * 1.5) * 0.15;
        mb.quad(c, [0.6 + a * 2, 2.8, 0.5 + w(a)], [0.6 + b * 2, 2.8, 0.5 + w(b)], [0.6 + b * 2, 4.6, 0.5 + w(b)], [0.6 + a * 2, 4.6, 0.5 + w(a)]);
      }
    },
  },
  fence: {
    label: "fence",
    fp: () => [4, 1],
    plates: () => 3,
    parts: (e) => [P("3633", "Fence 1 x 4 x 1", col(e.c, "white"))],
    draw: (mb, e) => {
      const c = col(e.c, "white");
      mb.box(c, 0, 0, 0.35, 4, 0.12, 0.65);
      for (let i = 0; i < 5; i++) mb.box(c, i * 0.95, 0, 0.4, i * 0.95 + 0.15, H, 0.6);
      mb.box(c, 0, H - 0.2, 0.4, 4, H, 0.6);
      mb.studs(c, 0, H, 0, 1, 1);
      mb.studs(c, 3, H, 0, 1, 1);
    },
  },
  cauldron: {
    label: "cauldron",
    fp: () => [2, 2],
    plates: () => 6,
    parts: (e) => [P("98374", "Minifigure Cauldron", "black"), P("4073", "Plate Round 1 x 1", col(e.c, "trans neon green"), 3)],
    draw: (mb, e) => {
      mb.frustum("black", 1, 0.1, 1, 0.6, 0.95, 0.6, 16, [true, false]);
      mb.frustum("black", 1, 0.7, 1, 0.95, 0.8, 0.6, 16, [false, false]);
      glowing(mb, () => {
        mb.cyl(col(e.c, "trans neon green"), 1, 1.15, 1, 0.78, 0.08, 16);
        for (const [dx, dz, r] of [[0, 0, 0.3], [0.25, 0.2, 0.2], [-0.2, -0.15, 0.22]]) mb.ellipsoid(col(e.c, "trans neon green"), [1 + dx, 1.45 + r, 1 + dz], [r, r, r], 8, 5);
      });
    },
  },
  rock: {
    label: "rock",
    fp: () => [2, 2],
    plates: () => 6,
    parts: (e) => [P("3003", "Brick 2 x 2", col(e.c, "dark gray")), P("3039", "Slope 45 2 x 2", col(e.c, "dark gray"))],
    // drawn as the parts it is made of: a 2x2 brick with a 2x2 slope on top
    draw: (mb, e) => {
      const c = col(e.c, "dark gray");
      mb.block(c, 0.015, 0, 0.015, 1.97, 1.97, 3, false);
      mb.studs(c, 0, 3 * PLATE, 0, 2, 1);
      const y0 = 3 * PLATE, y1 = 6 * PLATE;
      mb.box(c, 0.015, y0, 1.0, 1.985, y0 + 0.1, 1.985);
      mb.quad(c, [0.015, y0 + 0.1, 1.985], [1.985, y0 + 0.1, 1.985], [1.985, y1, 1.0], [0.015, y1, 1.0]);
      mb.quad(c, [0.015, y0, 1.0], [0.015, y1, 1.0], [1.985, y1, 1.0], [1.985, y0, 1.0]);
      mb.tri(c, [0.015, y0 + 0.1, 1.985], [0.015, y1, 1.0], [0.015, y0, 1.0]);
      mb.tri(c, [1.985, y0 + 0.1, 1.985], [1.985, y0, 1.0], [1.985, y1, 1.0]);
      mb.box(c, 0.015, y0, 0.015, 1.985, y1, 1.0, ["z1"]);
      mb.studs(c, 0, y1, 0, 2, 1);
    },
  },
  // ---- landscaping and finishing parts ----
  plate: {
    label: "plate",
    fp: (e) => { const [w, l] = plateWL(e); return [l, w]; },
    plates: () => 1,
    studTop: true,
    parts: (e) => { const [w, l] = plateWL(e); const [part, name] = PLATE_PART[`${w}x${l}`]; return [P(part, name, col(e.c, "green"))]; },
    draw: (mb, e) => {
      const [w, l] = plateWL(e);
      const c = col(e.c, "green");
      mb.box(c, 0.015, 0, 0.015, l - 0.015, PLATE, w - 0.015);
      mb.studs(c, 0, PLATE, 0, l, w);
    },
  },
  grass: {
    label: "plant",
    fp: () => [1, 1],
    plates: () => 2,
    parts: (e) => [P("32607", "Plate 1 x 1 Round with 3 Leaves", col(e.c, "bright green"))],
    draw: (mb, e) => {
      const c = col(e.c, "bright green");
      mb.cyl(c, 0.5, 0, 0.5, 0.42, PLATE * 0.7, 10);
      for (let l = 0; l < 3; l++) {
        const a = (l / 3) * Math.PI * 2 + (e.x * 1.7 + e.y) % 3;
        mb.ellipsoid(c, [0.5 + Math.cos(a) * 0.42, PLATE * 0.85, 0.5 + Math.sin(a) * 0.42], [0.34, 0.07, 0.2], 7, 3);
      }
    },
  },
  "round plate": {
    label: "round plate",
    fp: () => [1, 1],
    plates: () => 1,
    studTop: true,
    parts: (e) => [P("4073", "Plate Round 1 x 1", col(e.c, "light gray"))],
    draw: (mb, e) => {
      const c = col(e.c, "light gray");
      mb.cyl(c, 0.5, 0, 0.5, 0.47, PLATE, 16);
      mb.stud(c, 0.5, PLATE, 0.5);
    },
  },
  // 1x1 slope 30 ("cheese"): edges, rocks and roof trims
  cheese: {
    label: "slope 1 x 1",
    fp: () => [1, 1],
    plates: () => 2,
    parts: (e) => [P("54200", "Slope 30 1 x 1 x 2/3", col(e.c, "dark gray"))],
    draw: (mb, e) => {
      const c = col(e.c, "dark gray");
      const y1 = PLATE * 2;
      mb.quad(c, [0.02, 0.05, 0.98], [0.98, 0.05, 0.98], [0.98, y1, 0.08], [0.02, y1, 0.08]);
      mb.box(c, 0.02, 0, 0.02, 0.98, 0.05, 0.98, ["top"]);
      mb.quad(c, [0.02, 0, 0.02], [0.02, y1, 0.02], [0.98, y1, 0.02], [0.98, 0, 0.02]);
      mb.quad(c, [0.02, y1, 0.02], [0.02, y1, 0.08], [0.98, y1, 0.08], [0.98, y1, 0.02]);
      mb.tri(c, [0.02, 0.05, 0.98], [0.02, y1, 0.08], [0.02, 0.05, 0.02]);
      mb.tri(c, [0.98, 0.05, 0.98], [0.98, 0.05, 0.02], [0.98, y1, 0.08]);
    },
  },
  // wings: footprint is the hinge plate; the wing itself fans out sideways (n = 1 right, -1 left)
  wing: {
    label: "wing",
    fp: () => [1, 2],
    plates: () => 1,
    parts: (e) => [P(e.n === -1 ? "44302" : "44301", e.n === -1 ? "Hinge Plate 1 x 2 Locking with 2 Fingers" : "Hinge Plate 1 x 2 Locking with 1 Finger", col(e.c2 ?? e.c, "dark gray")), P(e.n === -1 ? "50305" : "50304", e.n === -1 ? "Wedge Plate 8 x 3 Left" : "Wedge Plate 8 x 3 Right", col(e.c, "dark red")), P(e.n === -1 ? "41770" : "41769", e.n === -1 ? "Wedge Plate 4 x 2 Left" : "Wedge Plate 4 x 2 Right", col(e.c2, "dark red"))],
    draw: (mb, e) => {
      const c = col(e.c, "dark red"), c2 = col(e.c2, c);
      const side = e.n === -1 ? -1 : 1;
      mb.block("dark gray", 0, 0, 0, 1, 2, 1, false);
      mb.with(chain(T(0.5, PLATE, 1), RZ(side * 0.55)), () => {
        // big wedge: long edge along z (body direction), reaching out along +x*side
        const pts: [number, number][] = side > 0 ? [[0, -1.5], [7.5, -3.6], [8, -2.4], [3, 1.5], [0, 1.5]] : [[0, -1.5], [0, 1.5], [-3, 1.5], [-8, -2.4], [-7.5, -3.6]];
        mb.prism(c, side > 0 ? pts : pts, 0, PLATE);
        const pts2: [number, number][] = side > 0 ? [[0.5, 0.5], [3.8, -0.9], [4.0, 0.2], [2.4, 2.4], [0.5, 2.4]] : [[-0.5, 0.5], [-0.5, 2.4], [-2.4, 2.4], [-4.0, 0.2], [-3.8, -0.9]];
        mb.prism(c2, pts2, PLATE, PLATE);
        for (const t of [0.25, 0.5, 0.75]) limb(mb, "dark gray", [0, PLATE * 1.2, 0], [side * 7.6 * t + side * 0.4, PLATE * 1.2, -3.0 * t - 0.2], 0.07, 0.05, 5);
      });
    },
  },
  cone: {
    label: "cone",
    fp: () => [1, 1],
    plates: () => 3,
    parts: (e) => [P("4589", "Cone 1 x 1", col(e.c, "white"))],
    draw: (mb, e) => {
      const c = col(e.c, "white");
      mb.frustum(c, 0.5, 0, 0.5, 0.48, 0.2, H * 0.9, 12);
      mb.cyl(c, 0.5, H * 0.9, 0.5, 0.2, H * 0.1, 10);
    },
  },
  // eye: a round tile on a side stud, looking out of the front of the head (sits in the cell in front)
  eye: {
    label: "eye",
    fp: () => [1, 1],
    plates: () => 3,
    parts: (e) => [P("98138", "Tile Round 1 x 1", col(e.c, "trans yellow"))],
    draw: (mb, e) => {
      mb.with(chain(T(0.5, 0.6, 0), RX(Math.PI / 2)), () => {
        glowing(mb, () => mb.cyl(col(e.c, "trans yellow"), 0, 0, 0, 0.44, 0.24, 14));
        mb.cyl("black", 0, 0.24, 0, 0.17, 0.03, 8);
      });
    },
  },
  monster: {
    label: "creature",
    fp: () => MONSTER_FOOTPRINT,
    plates: () => MONSTER_PLATES,
    parts: (e) => asmParts(monsterAssembly(monsterColors(e))),
    draw: (mb, e) => drawAsm(mb, monsterAssembly(monsterColors(e))),
  },
  dragon: {
    label: "dragon",
    fp: () => [10, 16],
    plates: () => 30,
    parts: (e) => asmParts(dragonAssembly(dragonColors(e))),
    draw: (mb, e) => drawAsm(mb, dragonAssembly(dragonColors(e))),
  },
  "path tile": {
    label: "path",
    fp: () => [2, 2],
    plates: () => 1,
    parts: (e) => [P("3068b", "Tile 2 x 2", col(e.c, "light gray"))],
    draw: (mb, e) => mb.box(col(e.c, "light gray"), 0.02, 0, 0.02, 1.98, PLATE, 1.98),
  },
  // fire breath: attached to the front of a head by a side stud; reaches out along the facing
  "fire breath": {
    label: "fire breath",
    fp: () => [1, 1],
    plates: () => 3,
    parts: () => [P("87087", "Brick 1 x 1 with Stud on Side", "dark gray"), P("64647", "Flame", "trans orange", 2), P("64647", "Flame", "trans yellow"), P("30153", "Rock 1 x 1 Gem Facetted", "trans orange")],
    draw: (mb) => {
      glowing(mb, () => {
        const pts: [V3, number, string][] = [[[0.5, 0.55, 0.2], 0.3, "trans yellow"], [[0.5, 0.65, 0.9], 0.48, "trans orange"], [[0.45, 0.85, 1.8], 0.66, "trans orange"], [[0.55, 1.1, 2.7], 0.58, "trans red"], [[0.5, 1.3, 3.4], 0.4, "trans orange"]];
        for (const [c, r, colr] of pts) mb.ellipsoid(colr, c, [r, r * 0.85, r * 1.1], 10, 6);
      });
    },
  },

  // ---- flat tiles (pitch lines, roads, floors): n studs long, 1 wide ----
  tile: {
    label: "tile",
    fp: (e) => [tileLen(e.n), 1],
    plates: () => 1,
    studTop: false,
    parts: (e) => [TILE_PART[tileLen(e.n)](col(e.c, "white"))],
    draw: (mb, e) => mb.box(col(e.c, "white"), 0.02, 0, 0.02, tileLen(e.n) - 0.02, PLATE, 0.98),
  },
  dot: {
    label: "round tile",
    fp: () => [1, 1],
    plates: () => 1,
    parts: (e) => [P("98138", "Tile Round 1 x 1", col(e.c, "white"))],
    draw: (mb, e) => mb.cyl(col(e.c, "white"), 0.5, 0, 0.5, 0.48, PLATE, 14),
  },
  // ---- football goal: two posts of round bricks, a 1x6 crossbar plate and a fence for the net ----
  goal: {
    label: "goal",
    fp: () => [6, 2],
    plates: () => 10,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", col(e.c, "white"), 6), P("3666", "Plate 1 x 6", col(e.c, "white")), P("3633", "Fence Lattice 1 x 4 x 1", col(e.c2, "white"))],
    draw: (mb, e) => {
      const c = col(e.c, "white"), n = col(e.c2, "white");
      for (const u of [0.5, 5.5]) for (let i = 0; i < 3; i++) mb.cyl(c, u, i * H, 1.5, 0.46, H, 12);
      mb.block(c, 0, 3 * H, 1, 6, 1, 1);
      // net: the fence at the back plus strings to the crossbar
      mb.box(n, 1, 0, 0.35, 5, 0.12, 0.65);
      for (let i = 0; i <= 8; i++) mb.box(n, 1 + i * 0.5 - 0.04, 0, 0.45, 1 + i * 0.5 + 0.04, H, 0.55);
      mb.box(n, 1, H - 0.15, 0.4, 5, H, 0.6);
      for (let i = 0; i <= 6; i++) {
        const u = i;
        limb(mb, n, [Math.min(5.5, Math.max(0.5, u)), H, 0.5], [Math.min(5.5, Math.max(0.5, u)), 3 * H, 1.5], 0.03, 0.03, 4);
      }
      for (const yy of [1.6, 2.4, 3.2]) limb(mb, n, [0.5, yy, 0.5 + (yy - H) / (2 * H)], [5.5, yy, 0.5 + (yy - H) / (2 * H)], 0.03, 0.03, 4);
    },
  },
  // ---- floodlight mast: 2x2 round bricks, a 2x4 plate and four headlight bricks with clear lenses ----
  floodlight: {
    label: "floodlight",
    fp: () => [4, 2],
    plates: (e) => 3 * floodH(e) + 4,
    parts: (e) => [P("3941", "Brick Round 2 x 2", col(e.c, "light gray"), floodH(e)), P("3020", "Plate 2 x 4", col(e.c, "light gray")), P("4070", "Brick 1 x 1 with Headlight", col(e.c, "light gray"), 4), P("98138", "Tile Round 1 x 1", "trans clear", 4)],
    draw: (mb, e) => {
      const c = col(e.c, "light gray"), h = floodH(e);
      for (let i = 0; i < h; i++) mb.cyl(c, 2, i * H, 1, 0.95, H, 16);
      mb.block(c, 0, h * H, 0, 4, 2, 1, false);
      for (let i = 0; i < 4; i++) {
        mb.block(c, i, h * H + PLATE, 1, 1, 1, 3);
        glowing(mb, () => mb.with(chain(T(i + 0.5, h * H + PLATE + 0.6, 2), RX(Math.PI / 2)), () => mb.cyl("trans clear", 0, 0, 0, 0.42, 0.12, 12)));
      }
      mb.box(c, 0.02, h * H + PLATE, 0.02, 3.98, h * H + PLATE + H, 0.98);
    },
  },
  ball: {
    label: "ball",
    fp: () => [1, 1],
    plates: () => 3,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", col(e.c, "white"))],
    draw: (mb, e) => {
      mb.ellipsoid(col(e.c, "white"), [0.5, 0.5, 0.5], [0.46, 0.46, 0.46], 12, 8);
      for (const [a, b] of [[0, 0.5], [2.1, 0.7], [4.2, 0.4], [1.2, 1.1]]) mb.ellipsoid("black", [0.5 + Math.cos(a) * 0.38 * Math.cos(b), 0.5 + Math.sin(b) * 0.38, 0.5 + Math.sin(a) * 0.38 * Math.cos(b)], [0.12, 0.12, 0.12], 6, 4);
    },
  },
  // ---- vehicle parts. A wheel set fills the bottom brick under the chassis (plate with pins up top). ----
  wheel: {
    label: "wheels",
    insert: true,
    studTop: true,
    fp: () => [2, 2],
    plates: () => 3,
    parts: (e) => [P("4600", "Plate 2 x 2 with 2 Wheel Pins", col(e.c2, "black")), P("4624", "Wheel Rim 6.4 x 8", col(e.c, "light gray"), 2), P("3641", "Tyre 6/50 x 8 Offset Tread", "black", 2)],
    draw: (mb, e) => {
      const rim = col(e.c, "light gray"), pl = col(e.c2, "black");
      mb.block(pl, 0, 2 * PLATE, 0, 2, 2, 1);
      // Rim 6.4 x 8 with tyre 6/50 x 8: each wheel is 8 mm wide (one stud) beside the 2-wide holder plate
      for (const [x0, x1] of [[-0.98, -0.02], [2.02, 2.98]]) {
        mb.with(chain(T(x0, 0.82, 1), RZ(-Math.PI / 2)), () => {
          mb.cyl("black", 0, 0, 0, 0.8, x1 - x0, 18);
          mb.cyl(rim, 0, x0 < 0 ? -0.02 : 0, 0, 0.45, x1 - x0 + 0.04, 12);
        });
      }
    },
  },
  windscreen: {
    label: "windscreen",
    insert: true,
    studTop: true,
    fp: () => [4, 2],
    plates: () => 6,
    parts: (e) => [P("3823", "Windscreen 2 x 4 x 2", col(e.c, "trans clear"))],
    draw: (mb, e) => {
      const c = col(e.c, "trans clear");
      mb.box(c, 0, 0, 1.4, 4, 0.3, 2);
      mb.quad(c, [0, 0.3, 1.95], [4, 0.3, 1.95], [4, 2 * H, 0.6], [0, 2 * H, 0.6]);
      mb.quad(c, [4, 0.3, 1.8], [0, 0.3, 1.8], [0, 2 * H, 0.45], [4, 2 * H, 0.45]);
      mb.box(c, 0, 2 * H - 0.25, 0, 4, 2 * H, 1);
      mb.box(c, 0, 0, 0, 0.12, 2 * H, 2);
      mb.box(c, 3.88, 0, 0, 4, 2 * H, 2);
      mb.studs(c, 0, 2 * H, 0, 4, 1);
    },
  },
  seat: {
    label: "seat",
    fp: () => [2, 2],
    plates: () => 4,
    parts: (e) => [P("4079", "Minifigure Seat 2 x 2", col(e.c, "black"))],
    draw: (mb, e) => {
      const c = col(e.c, "black");
      mb.box(c, 0.05, 0, 0.05, 1.95, PLATE * 1.2, 1.95);
      mb.box(c, 0.05, 0, 0.05, 1.95, PLATE * 4, 0.4);
    },
  },
  "steering wheel": {
    label: "steering wheel",
    fp: () => [2, 1],
    plates: () => 4,
    parts: () => [P("3829c01", "Steering Stand and Wheel", "black")],
    draw: (mb) => {
      mb.box("black", 0.1, 0, 0.1, 1.9, PLATE, 0.9);
      limb(mb, "black", [1, PLATE, 0.4], [1, 1.2, 0.75], 0.1, 0.1, 6);
      mb.with(chain(T(1, 1.3, 0.75), RX(-0.9)), () => mb.cyl("black", 0, -0.05, 0, 0.42, 0.1, 14));
    },
  },
  // a 1x1 brick with a headlight hole and a round lens: sits in the body like a brick
  headlight: {
    label: "light",
    insert: true,
    studTop: true,
    fp: () => [1, 1],
    plates: () => 3,
    parts: (e) => [P("4070", "Brick 1 x 1 with Headlight", col(e.c, "white")), P("98138", "Tile Round 1 x 1", col(e.c2, "trans clear"))],
    draw: (mb, e) => {
      mb.block(col(e.c, "white"), 0, 0, 0, 1, 1, 3);
      glowing(mb, () => mb.with(chain(T(0.5, 0.6, 1), RX(Math.PI / 2)), () => mb.cyl(col(e.c2, "trans clear"), 0, 0, 0, 0.42, 0.12, 12)));
    },
  },
  // helicopter rotor: a round brick hub and two crossed 1x8 plates
  rotor: {
    label: "rotor",
    fp: () => [1, 1],
    plates: () => 5,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", col(e.c2, "dark gray")), P("3460", "Plate 1 x 8", col(e.c, "dark gray"), 2)],
    draw: (mb, e) => {
      const c = col(e.c, "dark gray");
      mb.cyl(col(e.c2, "dark gray"), 0.5, 0, 0.5, 0.46, H, 12);
      mb.block(c, -3, H, 0, 8, 1, 1);
      mb.block(c, 0, H + PLATE, -3, 1, 8, 1);
    },
  },
  "traffic light": {
    label: "traffic light",
    fp: () => [1, 1],
    plates: () => 16,
    parts: (e) => [P("3062b", "Brick Round 1 x 1", col(e.c, "black"), 2), P("3062b", "Brick Round 1 x 1", "trans green"), P("3062b", "Brick Round 1 x 1", "trans yellow"), P("3062b", "Brick Round 1 x 1", "trans red"), P("4589", "Cone 1 x 1", col(e.c, "black"))],
    draw: (mb, e) => {
      const c = col(e.c, "black");
      for (let i = 0; i < 2; i++) mb.cyl(c, 0.5, i * H, 0.5, 0.3, H, 10);
      ["trans green", "trans yellow", "trans red"].forEach((tc, i) => glowing(mb, () => mb.cyl(tc, 0.5, (2 + i) * H, 0.5, 0.46, H, 12)));
      mb.frustum(c, 0.5, 5 * H, 0.5, 0.48, 0.2, H * 0.9, 12);
    },
  },
  bench: {
    label: "bench",
    fp: () => [4, 1],
    plates: () => 5,
    parts: (e) => [P("3005", "Brick 1 x 1", col(e.c2, "dark gray"), 2), P("3710", "Plate 1 x 4", col(e.c, "reddish brown")), P("2431", "Tile 1 x 4", col(e.c, "reddish brown"))],
    draw: (mb, e) => {
      const c = col(e.c, "reddish brown"), l = col(e.c2, "dark gray");
      mb.block(l, 0, 0, 0, 1, 1, 3);
      mb.block(l, 3, 0, 0, 1, 1, 3);
      mb.box(c, 0, H, 0, 4, H + 2 * PLATE, 1);
    },
  },
  antenna: {
    label: "antenna",
    fp: () => [1, 1],
    plates: () => 12,
    parts: (e) => [P("3957a", "Antenna 4H with Rounded Top", col(e.c, "black"))],
    draw: (mb, e) => {
      const c = col(e.c, "black");
      mb.cyl(c, 0.5, 0, 0.5, 0.4, PLATE, 10);
      mb.cyl(c, 0.5, PLATE, 0.5, 0.08, 4 * H - PLATE, 6);
      mb.ellipsoid(c, [0.5, 4 * H, 0.5], [0.14, 0.14, 0.14], 6, 4);
    },
  },
  "rock pile": {
    label: "rocks",
    fp: () => [2, 2],
    plates: () => 6,
    parts: (e) => [P("3003", "Brick 2 x 2", col(e.c, "dark gray")), P("3039", "Slope 45 2 x 2", col(e.c, "dark gray"))],
    draw: (mb, e) => {
      const c = col(e.c, "dark gray");
      mb.block(c, 0, 0, 0, 2, 2, 3);
      mb.prism(c, [[0, 0], [2, 0], [2, 1], [0, 1]], H, 0.2);
      mb.quad(c, [0, H, 2], [2, H, 2], [2, 2 * H, 1], [0, 2 * H, 1]);
      mb.box(c, 0, H, 0, 2, 2 * H, 1);
    },
  },
};

function windowShape(mb: MeshBuilder, fc: string, gc: string, w: number, h: number, arched = false) {
  const t = 0.22;
  mb.box(fc, 0, 0, 0.1, w, t, 0.9);
  mb.box(fc, 0, h - t, 0.1, w, h, 0.9);
  mb.box(fc, 0, 0, 0.1, t, h, 0.9);
  mb.box(fc, w - t, 0, 0.1, w, h, 0.9);
  mb.studs(fc, 0, h, 0, w, 1);
  if (arched) {
    // rounded top inside the frame
    for (let s = 0; s < 8; s++) {
      const a0 = (s / 8) * Math.PI, a1 = ((s + 1) / 8) * Math.PI;
      const r = w / 2 - t, cy = h - t - r;
      const p = (a: number): [number, number] => [w / 2 + Math.cos(a) * r, cy + Math.sin(a) * r];
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      mb.quad(fc, [x0, y0, 0.12], [x1, y1, 0.12], [x1, h - t, 0.12], [x0, h - t, 0.12]);
    }
  }
  mb.box(gc, t, t, 0.45, w - t, h - t, 0.55);
  mb.box(fc, w / 2 - 0.06, t, 0.5, w / 2 + 0.06, h - t, 0.62);
  mb.box(fc, t, h * 0.55, 0.5, w - t, h * 0.55 + 0.1, 0.62);
}

function monsterColors(e: Extra): MonsterColors {
  return e.monster ?? { kind: "monster", ...MONSTER_DEFAULTS.monster };
}

function dragonColors(e: Extra): DragonColors {
  return e.dragon ?? { body: col(e.c, "dark red"), belly: col(e.c2, "dark orange"), wings: col(e.c2, "dark orange"), horns: "pearl gold", eyes: "trans yellow", fire: true };
}

export function extraDef(t: ExtraKind) {
  return DEFS[t];
}

/** Footprint after turning. */
export function footprint(e: Extra): [number, number] {
  const [w, d] = DEFS[e.t].fp(e);
  return e.r % 2 === 1 ? [d, w] : [w, d];
}

export function extraParts(e: Extra): ExtraPart[] {
  return DEFS[e.t].parts(e);
}

export function extraPieceCount(e: Extra) {
  return extraParts(e).reduce((s, p) => s + p.qty, 0);
}

/** Local-to-world transform of an extra. */
export function extraMatrix(e: Extra): M {
  const [w, d] = DEFS[e.t].fp(e);
  const [W, D] = footprint(e);
  return chain(T(e.x + W / 2, e.z * PLATE, e.y + D / 2), RY(((e.r % 4) * Math.PI) / 2), T(-w / 2, 0, -d / 2));
}

export function extraMesh(mb: MeshBuilder, e: Extra, index: number) {
  mb.owner = "x";
  mb.index = index;
  mb.with(extraMatrix(e), () => DEFS[e.t].draw(mb, e));
  mb.glow = false;
}

export function describeExtra(e: Extra) {
  return DEFS[e.t].label;
}
