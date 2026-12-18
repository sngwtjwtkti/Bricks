/**
 * Real figure parts for "Your figure": every hair piece and hat the figure page offers, how the
 * figure preview draws it, and its part id in the shared parts library (src/lib/engine/library.ts,
 * where each id is checked against the LDraw parts library and its real shape is baked).
 * This file only picks parts and drawing settings; the part list itself lives in the library.
 *
 * Faces, glasses, beard stubble and torso prints are printed on the plain head and torso, so they
 * have no part of their own. A long beard is the separate beard piece (6132).
 */

export type Fringe = "none" | "straight" | "side-left" | "side-right" | "centre" | "swept-back" | "quiff";
export type HairLength = "none" | "ear" | "chin" | "shoulder" | "long" | "very long";
export type Texture = "smooth" | "wavy" | "curly" | "spiky" | "coils" | "tousled";
export type HairExtra = "bun" | "high bun" | "two buns" | "ponytail" | "pigtails" | "braid" | "mohawk" | "flat top" | "short ponytail";

/** How the preview draws a hair piece (front view). */
export interface HairDraw {
  /** Height of the hair above the head top, 0 (flat) to 1 (very tall). */
  top: number;
  /** Half width of the hair, in head widths (0.5 = hugs the head, 0.8 = very wide). */
  width: number;
  fringe: Fringe;
  length: HairLength;
  texture: Texture;
  extra?: HairExtra;
}

export type HairGroup = "No hair" | "Short" | "Curly" | "Medium" | "Long" | "Tied up" | "Hats";

export interface HairPiece {
  label: string;
  group: HairGroup;
  /** LDraw part number, or null when nothing is fitted (bald, buzz cut printed on the head). */
  part: string | null;
  ldraw: string | null;
  draw: HairDraw | null;
  /** For hats: the kind the preview draws. */
  hat?: HatKind;
}

export type HatKind = "cap" | "beanie" | "fedora" | "top hat" | "wide brim" | "bowler" | "crown" | "wizard hat" | "pirate hat" | "space helmet" | "chef hat" | "hard hat" | "hood";

const h = (top: number, width: number, fringe: Fringe, length: HairLength, texture: Texture, extra?: HairExtra): HairDraw => ({ top, width, fringe, length, texture, extra });

/** Every hair style and hat on the figure page. Old saved values (short, long, curly, ...) stay valid. */
export const HAIR_PIECES = {
  bald: { label: "bald", group: "No hair", part: null, ldraw: null, draw: null },
  "buzz cut": { label: "buzz cut", group: "No hair", part: null, ldraw: null, draw: h(0, 0.5, "swept-back", "none", "smooth") },

  short: { label: "short", group: "Short", part: "3901", ldraw: "Minifig Hair Male", draw: h(0.18, 0.55, "straight", "ear", "smooth") },
  "short tousled": { label: "short tousled", group: "Short", part: "40233", ldraw: "Minifig Hair Short Tousled", draw: h(0.24, 0.56, "straight", "ear", "tousled") },
  "side part": { label: "side part", group: "Short", part: "62810", ldraw: "Minifig Hair Short, Tousled with Side Parting", draw: h(0.22, 0.55, "side-left", "ear", "smooth") },
  "tousled side part": { label: "tousled side part", group: "Short", part: "87991", ldraw: "Minifig Hair Tousled with Side Parting", draw: h(0.26, 0.57, "side-right", "ear", "tousled") },
  "combed sideways": { label: "combed sideways", group: "Short", part: "99930", ldraw: "Minifig Hair Short Combed Sideways with Left Parting", draw: h(0.2, 0.54, "side-left", "ear", "smooth") },
  "swept back": { label: "swept back", group: "Short", part: "61183", ldraw: "Minifig Hair Swept Back Tousled", draw: h(0.28, 0.55, "swept-back", "ear", "tousled") },
  "slicked back": { label: "slicked back", group: "Short", part: "64798", ldraw: "Minifig Hair Backslick", draw: h(0.14, 0.53, "swept-back", "ear", "smooth") },
  quiff: { label: "quiff", group: "Short", part: "98726", ldraw: "Minifig Hair Swept Right with Front Curl", draw: h(0.42, 0.55, "quiff", "ear", "smooth") },
  spiky: { label: "spiky", group: "Short", part: "53981", ldraw: "Minifig Hair Spiky Short", draw: h(0.36, 0.56, "straight", "ear", "spiky") },
  "flat top": { label: "flat top", group: "Short", part: "30608", ldraw: "Minifig Hair Flat Top", draw: h(0.4, 0.53, "swept-back", "ear", "smooth", "flat top") },
  mohawk: { label: "mohawk", group: "Short", part: "93563", ldraw: "Minifig Hair Mohawk", draw: h(0.5, 0.2, "none", "none", "spiky", "mohawk") },
  "short wavy": { label: "short wavy", group: "Short", part: "11256", ldraw: "Minifig Hair Short, Wavy with Side Part", draw: h(0.26, 0.57, "side-right", "ear", "wavy") },
  "bowl cut": { label: "bowl cut", group: "Short", part: "40240", ldraw: "Minifig Hair Short Bowl Cut", draw: h(0.2, 0.58, "straight", "ear", "smooth") },
  rocker: { label: "rocker", group: "Short", part: "98371", ldraw: "Minifig Hair Rocker with Sideburns", draw: h(0.34, 0.57, "quiff", "ear", "smooth") },

  coils: { label: "short curls", group: "Curly", part: "21778", ldraw: "Minifig Hair Coiled", draw: h(0.3, 0.6, "straight", "ear", "coils") },
  afro: { label: "afro", group: "Curly", part: "87995", ldraw: "Minifig Hair Bubble Style (Afro)", draw: h(0.62, 0.82, "straight", "chin", "coils") },
  "very curly": { label: "very curly", group: "Curly", part: "29634", ldraw: "Minifig Hair Female Very Curly - Parted in Middle", draw: h(0.4, 0.74, "centre", "shoulder", "curly") },
  "long curls": { label: "long curls", group: "Curly", part: "11255", ldraw: "Minifig Hair Long with Curls", draw: h(0.3, 0.66, "side-left", "long", "curly") },

  bob: { label: "bob", group: "Medium", part: "62711", ldraw: "Minifig Hair Short Bob Cut", draw: h(0.22, 0.6, "straight", "chin", "smooth") },
  "wide bob": { label: "wide bob", group: "Medium", part: "95328", ldraw: "Minifig Hair Mid-Length Smooth Wide Bob Cut", draw: h(0.24, 0.7, "side-left", "chin", "smooth") },
  "curled ends": { label: "curled ends", group: "Medium", part: "59362", ldraw: "Minifig Hair Short with Curled Ends", draw: h(0.24, 0.62, "side-right", "chin", "wavy") },
  "mid tousled": { label: "mid-length tousled", group: "Medium", part: "88283", ldraw: "Minifig Hair Mid-Length Tousled with Centre Parting", draw: h(0.24, 0.62, "centre", "chin", "tousled") },
  "shoulder length": { label: "shoulder length", group: "Medium", part: "4530", ldraw: "Minifig Hair Shoulder Length", draw: h(0.22, 0.6, "straight", "shoulder", "smooth") },
  layered: { label: "layered", group: "Medium", part: "92746", ldraw: "Minifig Hair Tousled and Layered", draw: h(0.28, 0.63, "side-left", "shoulder", "tousled") },

  "long straight": { label: "long straight", group: "Long", part: "40239", ldraw: "Minifig Hair Long Straight", draw: h(0.2, 0.6, "straight", "long", "smooth") },
  "long centre part": { label: "long, centre part", group: "Long", part: "41612", ldraw: "Minifig Hair Long and Straight Parted in the Middle", draw: h(0.2, 0.6, "centre", "long", "smooth") },
  "long side part": { label: "long, side part", group: "Long", part: "92083", ldraw: "Minifig Hair Female Long Straight with Left Side Parting", draw: h(0.22, 0.62, "side-left", "long", "smooth") },
  "long wavy": { label: "long wavy", group: "Long", part: "40251", ldraw: "Minifig Hair Long Wavy", draw: h(0.26, 0.64, "side-right", "long", "wavy") },
  "long tousled": { label: "long tousled", group: "Long", part: "20595", ldraw: "Minifig Hair Long Tousled with Centre Parting", draw: h(0.26, 0.64, "centre", "long", "tousled") },
  "long front lock": { label: "long with front lock", group: "Long", part: "85974", ldraw: "Minifig Hair Long with One Front Lock", draw: h(0.24, 0.62, "side-right", "very long", "smooth") },

  ponytail: { label: "ponytail", group: "Tied up", part: "87990", ldraw: "Minifig Hair with Ponytail and Swept Sideways Fringe", draw: h(0.2, 0.55, "side-left", "ear", "smooth", "ponytail") },
  "ponytail with bangs": { label: "ponytail with bangs", group: "Tied up", part: "62696", ldraw: "Minifig Hair Ponytail with Long Bangs", draw: h(0.2, 0.56, "straight", "ear", "smooth", "ponytail") },
  "short ponytail": { label: "short ponytail", group: "Tied up", part: "17630", ldraw: "Minifig Hair Straight Cut with Short Ponytail", draw: h(0.18, 0.55, "straight", "ear", "smooth", "short ponytail") },
  "pulled back": { label: "pulled back", group: "Tied up", part: "92756", ldraw: "Minifig Hair Pulled Back", draw: h(0.16, 0.54, "swept-back", "ear", "smooth") },
  bun: { label: "bun", group: "Tied up", part: "99240", ldraw: "Minifig Hair Swept Back Into Bun", draw: h(0.16, 0.54, "swept-back", "ear", "smooth", "bun") },
  "high bun": { label: "high bun", group: "Tied up", part: "27186", ldraw: "Minifig Hair with Large High Bun", draw: h(0.16, 0.55, "centre", "ear", "smooth", "high bun") },
  "two buns": { label: "two buns", group: "Tied up", part: "30409", ldraw: "Minifig Hair with Two Buns", draw: h(0.16, 0.55, "centre", "ear", "smooth", "two buns") },
  pigtails: { label: "pigtails", group: "Tied up", part: "3625", ldraw: "Minifig Hair Female with Pigtails", draw: h(0.18, 0.56, "straight", "ear", "smooth", "pigtails") },
  braid: { label: "side braid", group: "Tied up", part: "59363", ldraw: "Minifig Hair Long with French Braid", draw: h(0.2, 0.58, "side-left", "ear", "smooth", "braid") },

  // older saved names (kept so saved figures still open)
  long: { label: "long", group: "Long", part: "40239", ldraw: "Minifig Hair Long Straight", draw: h(0.2, 0.6, "straight", "long", "smooth") },
  curly: { label: "curly", group: "Curly", part: "21778", ldraw: "Minifig Hair Coiled", draw: h(0.3, 0.6, "straight", "ear", "coils") },

  cap: { label: "baseball cap", group: "Hats", part: "4485", ldraw: "Minifig Cap with Long Flat Peak", draw: null, hat: "cap" },
  beanie: { label: "beanie", group: "Hats", part: "41334", ldraw: "Minifig Hat Knit Cap", draw: null, hat: "beanie" },
  fedora: { label: "fedora", group: "Hats", part: "61506", ldraw: "Minifig Hat Fedora", draw: null, hat: "fedora" },
  "top hat": { label: "top hat", group: "Hats", part: "3878", ldraw: "Minifig Top Hat", draw: null, hat: "top hat" },
  "wide brim hat": { label: "wide brim hat", group: "Hats", part: "30167", ldraw: "Minifig Hat Wide Brim Flat", draw: null, hat: "wide brim" },
  bowler: { label: "bowler hat", group: "Hats", part: "95674", ldraw: "Minifig Hat Bowler", draw: null, hat: "bowler" },
  hood: { label: "hood", group: "Hats", part: "30381", ldraw: "Minifig Hood", draw: null, hat: "hood" },
  crown: { label: "crown", group: "Hats", part: "71015", ldraw: "Minifig Hat Crown", draw: null, hat: "crown" },
  "wizard hat": { label: "wizard hat", group: "Hats", part: "6131", ldraw: "Minifig Wizards Hat", draw: null, hat: "wizard hat" },
  "pirate hat": { label: "pirate hat", group: "Hats", part: "2544", ldraw: "Minifig Hat Tricorne", draw: null, hat: "pirate hat" },
  "space helmet": { label: "space helmet", group: "Hats", part: "3842b", ldraw: "Minifig Helmet Classic with Thick Chin Guard and Visor Dimples", draw: null, hat: "space helmet" },
  "chef hat": { label: "chef hat", group: "Hats", part: "3898", ldraw: "Minifig Cook's Hat", draw: null, hat: "chef hat" },
  "hard hat": { label: "hard hat", group: "Hats", part: "3833", ldraw: "Minifig Construction Helmet", draw: null, hat: "hard hat" },
} as const satisfies Record<string, HairPiece>;

export type HairStyle = keyof typeof HAIR_PIECES;
export const HAIR_STYLE_IDS = Object.keys(HAIR_PIECES) as HairStyle[];
/** Old names that stay valid but are not offered again in the picker. */
const LEGACY = new Set<HairStyle>(["long", "curly"]);
export const HAIR_GROUPS: HairGroup[] = ["No hair", "Short", "Curly", "Medium", "Long", "Tied up", "Hats"];
export const hairInGroup = (g: HairGroup) => HAIR_STYLE_IDS.filter((id) => HAIR_PIECES[id].group === g && !LEGACY.has(id));
export const isHat = (s: HairStyle) => HAIR_PIECES[s].group === "Hats";
export const hairPiece = (s: string): HairPiece => (HAIR_PIECES as Record<string, HairPiece>)[s] ?? HAIR_PIECES.short;

/** Separate beard piece, fitted under the head for a long beard. */
export const BEARD_PART = { part: "6132", ldraw: "Minifig Hair Beard" } as const;
/** The plain parts every figure is built from (the face and torso are printed on these). */
export const BODY_PARTS = {
  head: { part: "3626c", ldraw: "Minifig Head with Hollow Stud" },
  torso: { part: "973", ldraw: "Minifig Torso" },
  armLeft: { part: "3819", ldraw: "Minifig Arm Left" },
  armRight: { part: "3818", ldraw: "Minifig Arm Right" },
  hand: { part: "3820", ldraw: "Minifig Hand" },
  hips: { part: "3815", ldraw: "Minifig Hips" },
  legLeft: { part: "3817", ldraw: "Minifig Leg Left" },
  legRight: { part: "3816", ldraw: "Minifig Leg Right" },
} as const;

/** What a figure holds: the real accessory part (library id), its colour, and its seat in the grip. */
export interface HeldItem { part: string; color: string; twoHands?: boolean; m?: number[] }
/** A seat in the grip: the item's grip point moved to the hand, optionally turned first. */
const seat = (gx: number, gy: number, gz: number, rot: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1]) => {
  const t = [-(rot[0] * gx + rot[1] * gy + rot[2] * gz), -(rot[3] * gx + rot[4] * gy + rot[5] * gz), -(rot[6] * gx + rot[7] * gy + rot[8] * gz)];
  return [...rot, ...t];
};
/** Turn about the grip so a blade faces forward. */
const TURN = [0, 0, -1, 0, 1, 0, 1, 0, 0];
/** Turn an item whose handle runs along its z so the handle lies along the grip. */
const ZUP = [1, 0, 0, 0, 0, 1, 0, -1, 0];
export const HELD_ITEMS: Record<string, HeldItem> = {
  cup: { part: "3899", color: "white", m: seat(0, 10, 19) },
  magnifier: { part: "30152", color: "black", m: seat(0, 52, 0) },
  wrench: { part: "4006", color: "light gray" },
  screwdriver: { part: "6246", color: "light gray" },
  "frying pan": { part: "4528", color: "black", m: seat(0, 4, 25, ZUP) },
  megaphone: { part: "4349", color: "white", m: seat(0, 16, 0) },
  "fishing rod": { part: "2614", color: "dark brown" },
  shovel: { part: "3837", color: "dark gray" },
  broom: { part: "3836", color: "dark brown" },
  hairbrush: { part: "3852", color: "bright pink" },
  torch: { part: "3959", color: "dark brown", m: seat(0, 15, 0) },
  wand: { part: "6124", color: "dark brown" },
  staff: { part: "30374", color: "dark brown", m: seat(0, 30, 0) },
  sword: { part: "3847", color: "flat silver", m: seat(0, 14, 0, TURN) },
  "sword and shield": { part: "3847", color: "flat silver", m: seat(0, 14, 0, TURN) },
  bow: { part: "4499", color: "reddish brown" },
  spear: { part: "4497", color: "dark brown", m: seat(0, 20, 0) },
};
/** Where the shield sits in the other hand. */
export const SHIELD_SEAT = seat(0, 12, -6, TURN);
/** The item a figure holds, if its part is in the library. */
export const heldItem = (accessory: string): HeldItem | null => HELD_ITEMS[accessory] ?? null;
