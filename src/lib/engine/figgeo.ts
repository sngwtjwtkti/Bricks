/**
 * Minifigures built from the real parts (head, torso, arms, hands, hips, legs, hair or hat, held
 * items), placed with the standard LDraw minifigure offsets. Used whenever those part shapes are
 * loaded; otherwise the simple drawn figure in extras.ts is used.
 *
 * LDraw space: the figure faces -z, -y is up, the torso's origin is at the neck, legs end at y = 72.
 */
import type { Fig } from "./extras";
import { LIBRARY_BY_ID } from "./library";

type M = number[]; // 12: 3x3 row-major + translation x y z

const T = (x: number, y: number, z: number): M => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const RX = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; };
const RZ = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
const RYm = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0]; };
export function mulM(a: M, b: M): M {
  const r = new Array(12).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  for (let i = 0; i < 3; i++) r[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i];
  return r;
}
const chainM = (...ms: M[]) => ms.reduce((a, b) => mulM(a, b));

export interface FigPart { part: string; color: string; m: M }

/** Hair or hat part for each hat style the planner knows (all in the checked library). */
export const HAT_PART: Record<string, string> = {
  hair: "3901", "long hair": "40251", wizard: "6131", helmet: "3844", crown: "71015", pirate: "2544", cap: "4485",
  "police hat": "3624", "hard hat": "3833", "fire helmet": "3834", hood: "30381", space: "3842b", witch: "6131", "chef hat": "3898",
};
/** Default colour of each hat style (the same as the parts list). */
export const HAT_COLOR: Record<string, string> = {
  wizard: "dark purple", witch: "black", hood: "dark green", helmet: "flat silver", crown: "pearl gold", hair: "reddish brown",
  "long hair": "reddish brown", pirate: "black", space: "white", cap: "red", "hard hat": "yellow", "fire helmet": "white",
  "police hat": "black", "chef hat": "white",
};
/** Held items that have a real part in the library. */
const HOLD_PART: Record<string, string> = { sword: "3847", "sword and shield": "3847", spear: "4497", staff: "30374", torch: "3959", bow: "4499", wand: "6124" };

/** Every part a real-part minifigure may use (for loading their shapes). */
export const MINIFIG_GEO_PARTS = ["973", "3626c", "3815", "3816", "3817", "3818", "3819", "3820", "6132", "3846", "30153", ...new Set([...Object.values(HAT_PART), ...Object.values(HOLD_PART)])].filter((p) => LIBRARY_BY_ID[p]);

/**
 * The parts of one minifigure in LDraw space (origin: middle of the figure's footprint at the bottom
 * of the legs; facing -z). `hair` may name any hair or headgear part from the library.
 */
export function figParts(f: Fig): FigPart[] {
  const skin = f.skin ?? "yellow", torso = f.torso, legs = f.legs;
  const out: FigPart[] = [];
  const base = T(0, -72, 0); // torso origin above the feet
  const at = (part: string, color: string, m: M) => out.push({ part, color, m: mulM(base, m) });
  at("973", torso, T(0, 0, 0));
  at("3626c", skin, T(0, -24, 0));
  at("3815", legs, T(0, 32, 0));
  at("3816", legs, T(0, 44, 0));
  at("3817", legs, T(0, 44, 0));
  const pose = f.pose ?? "stand";
  // arms swing about the shoulder (x axis); a raised right arm for casting, attacking and waving
  const lift = pose === "cast" ? -1.2 : pose === "attack" ? -1.45 : pose === "wave" ? -2.4 : -0.15;
  const right = chainM(T(-15.552, 9, 0), RZ(0.17), RX(lift));
  const left = chainM(T(15.552, 9, 0), RZ(-0.17), RX(f.hold === "sword and shield" ? -0.6 : -0.15));
  at("3818", torso, right);
  at("3819", torso, left);
  const handL = chainM(T(-5, 16, -9.5), RX(Math.PI / 4));
  const rHand = chainM(right, T(-5, 16, -9.5), RX(Math.PI / 4));
  const lHand = chainM(left, T(5, 16, -9.5), RX(Math.PI / 4));
  void handL;
  at("3820", skin, rHand);
  at("3820", skin, lHand);
  // head: hair or headgear
  const hat = f.hat && f.hat !== "none" ? f.hat : null;
  const hairPart = f.hair && LIBRARY_BY_ID[f.hair] ? f.hair : hat ? HAT_PART[hat] : null;
  if (hairPart) at(hairPart, f.hatColor ?? (hat ? HAT_COLOR[hat] : null) ?? "reddish brown", T(0, -24, 0));
  if (f.beard) at("6132", f.beard, T(0, -24, 0));
  // held items: in the right hand, grip along the hand's axis
  const hp = f.hold ? HOLD_PART[f.hold] : null;
  // the item stands upright in the fist, whatever the arm is doing
  const grip = (h: M, dz: number) => T(h[9], h[10] + 2, h[11] + dz);
  // a staff is a 4L bar held a third of the way up, with a glowing gem on top
  const up = f.hold === "staff" ? -56 : 0;
  if (hp) at(hp, f.holdColor ?? (hp === "3847" ? "flat silver" : "reddish brown"), chainM(grip(rHand, -2), T(0, up, 0)));
  if (f.hold === "staff") at("30153", f.magic ?? "trans light blue", chainM(grip(rHand, -2), T(0, up - 6, 0)));
  if (f.hold === "sword and shield") at("3846", f.trim ?? "flat silver", chainM(T(lHand[9] + 4, lHand[10] - 4, lHand[11] - 8), RYm(0)));
  return out;
}
