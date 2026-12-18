/**
 * "Your figure": a custom printed figure built in the figure builder (or matched from a photo in the
 * browser), saved as a one-figure design so it uses the same studio, checkout and staff review as kits.
 *
 * The figure's full look (face, hair, torso print, name) is kept with the version as a "figure-spec:"
 * note, because the brick engine only knows colours and hat shapes.
 */
import { z } from "zod";
import { COLOR_NAMES } from "./engine/catalog";
import type { Blueprint } from "./engine/blueprint";
import type { Fig } from "./engine/extras";
import { BEARD_PART, BODY_PARTS, HAIR_STYLE_IDS, hairPiece, heldItem, type HairStyle } from "./figure-parts";

const color = z.enum(COLOR_NAMES as [string, ...string[]]);

/** Skin tones the print shop matches (catalog colours). */
export const SKIN_TONES = ["light nougat", "nougat", "medium nougat", "medium brown", "reddish brown", "dark brown", "dark orange", "yellow"] as const;
/** Hair colours of real figure hair pieces, lightest to darkest, then fun colours. */
export const HAIR_COLORS = ["white", "bright light yellow", "tan", "dark tan", "medium nougat", "dark orange", "medium brown", "reddish brown", "dark brown", "black", "light gray", "dark gray", "red", "bright pink", "medium azure", "dark purple", "lime"] as const;
export const HAIR_STYLES = HAIR_STYLE_IDS as [HairStyle, ...HairStyle[]];
export const FACES = ["smile", "grin", "calm", "wink", "surprised", "determined", "smirk", "laugh", "shy", "cheeky"] as const;
export const PRINTS = ["plain", "t-shirt", "v-neck", "collared shirt", "sweater", "hoodie", "zip jacket", "open jacket", "suit", "suit and tie", "shirt and tie", "jacket", "stripes", "dress", "overalls", "armour", "lab coat", "sports top", "space suit", "heart", "star", "initial"] as const;
export const FACIAL_HAIR = ["none", "stubble", "moustache", "goatee", "short beard", "full beard", "long beard"] as const;
export const GLASSES = ["none", "rectangle", "round", "sunglasses"] as const;
export const ACCESSORIES = ["none", "cup", "magnifier", "wrench", "screwdriver", "frying pan", "megaphone", "fishing rod", "shovel", "broom", "hairbrush", "book", "lantern", "torch", "wand", "staff", "sword", "sword and shield", "bow", "spear"] as const;
/** Shoe colours printed on the feet (none: the feet are the colour of the legs). */
export const SHOE_COLORS = ["white", "black", "dark brown", "reddish brown", "dark tan", "light gray", "red", "dark blue"] as const;

export const FigureSpecSchema = z.object({
  name: z.string().trim().min(1).max(24),
  skin: color,
  hair: z.enum(HAIR_STYLES),
  hairColor: color,
  face: z.enum(FACES),
  glasses: z.boolean(),
  beard: z.boolean(),
  freckles: z.boolean(),
  torso: color,
  print: z.enum(PRINTS),
  printColor: color,
  initial: z.string().max(1).optional(),
  legs: color,
  accessory: z.enum(ACCESSORIES),
  cape: color.nullable(),
  /** Finer details (all optional so figures saved before them still open). */
  facialHair: z.enum(FACIAL_HAIR).optional(),
  glassesStyle: z.enum(GLASSES).optional(),
  /** Tie colour for "suit and tie" and "shirt and tie". */
  tie: color.nullable().optional(),
  /** Arm colour when it differs from the top (short sleeves show skin-coloured arms). */
  arms: color.nullable().optional(),
  /** Eyelashes on the face print. */
  lashes: z.boolean().optional(),
  /** Shoes printed on the feet. */
  shoes: color.nullable().optional(),
  /** Gloves (the hands' colour, where it isn't the skin). */
  gloves: color.nullable().optional(),
  /** Smile lines, eye bags and a chin line for an older or more lived-in face. */
  lines: z.boolean().optional(),
  /** Where the look came from: built by hand, matched from a photo (in the browser), or a preset. */
  source: z.enum(["builder", "photo", "preset"]),
});
export type FigureSpec = z.infer<typeof FigureSpecSchema>;

export const FIGURE_PRICE_CENTS = 1499;
export const FIGURE_NOTE = "figure-spec:";

export const DEFAULT_FIGURE: FigureSpec = {
  name: "Me",
  skin: "light nougat",
  hair: "short",
  hairColor: "dark brown",
  face: "smile",
  glasses: false,
  beard: false,
  freckles: false,
  torso: "medium azure",
  print: "hoodie",
  printColor: "white",
  legs: "dark blue",
  accessory: "none",
  cape: null,
  source: "builder",
};

export const facialHairOf = (s: FigureSpec): (typeof FACIAL_HAIR)[number] => s.facialHair ?? (s.beard ? "full beard" : "none");
export const glassesOf = (s: FigureSpec): (typeof GLASSES)[number] => s.glassesStyle ?? (s.glasses ? "rectangle" : "none");
/** Keeps the older yes/no fields in step with the detailed ones. */
export function normalizeFigure(s: FigureSpec): FigureSpec {
  const fh = facialHairOf(s), gl = glassesOf(s);
  return { ...s, facialHair: fh, glassesStyle: gl, beard: fh !== "none" && fh !== "stubble", glasses: gl !== "none" };
}

const HAT_FIG: Partial<Record<string, Fig["hat"]>> = {
  cap: "cap", beanie: "hood", hood: "hood", crown: "crown", "wizard hat": "wizard", "pirate hat": "pirate", "space helmet": "space", "chef hat": "chef hat", "hard hat": "hard hat",
  fedora: "police hat", "top hat": "police hat", "wide brim": "pirate", bowler: "police hat",
};
/** The engine's nearest headgear shape, for the 3D view. */
function engineHat(style: string): Fig["hat"] {
  const p = hairPiece(style);
  if (p.hat) return HAT_FIG[p.hat] ?? "cap";
  if (!p.draw || p.draw.length === "none") return "none";
  return p.draw.length === "shoulder" || p.draw.length === "long" || p.draw.length === "very long" ? "long hair" : "hair";
}

/** The engine's figure (colours and shapes only) for the 3D view and the parts list. */
export function figureToFig(s: FigureSpec): Fig {
  return {
    skin: s.skin,
    torso: s.torso,
    trim: s.print === "plain" ? undefined : s.printColor,
    legs: s.print === "dress" ? s.torso : s.legs,
    hat: engineHat(s.hair),
    // the real hair piece or hat from the shared parts library (wins over hat in the 3D view)
    hair: hairPiece(s.hair).part ?? undefined,
    hatColor: s.hairColor,
    beard: facialHairOf(s) === "long beard" ? s.hairColor : undefined, // shorter beards are printed on the face
    cape: s.cape ?? undefined,
    hold: s.accessory === "none" ? undefined : s.accessory,
    pose: "stand",
  } as Fig;
}

/** A one-figure blueprint: the figure on a small display plate with its name. */
export function figureBlueprint(s: FigureSpec): Blueprint {
  return {
    title: `${s.name}: custom figure`.slice(0, 60),
    summary: `A custom printed figure of ${s.name}: ${describeFigure(s)}.`.slice(0, 400),
    baseplate: null,
    ops: [
      { op: "box", x0: 0, x1: 3, y0: 0, y1: 3, z0: 0, z1: 0, color: "dark gray" },
      { op: "figure", x: 1, y: 1, facing: "+y", fig: figureToFig(s), label: s.name },
    ] as Blueprint["ops"],
  };
}

export function describeFigure(s: FigureSpec): string {
  const piece = hairPiece(s.hair);
  const hair = s.hair === "bald" ? "no hair" : piece.hat ? `a ${s.hairColor} ${piece.label}` : `${s.hairColor} ${piece.label} hair`;
  const fh = facialHairOf(s), gl = glassesOf(s);
  const extras = [gl !== "none" && (gl === "sunglasses" ? "sunglasses" : `${gl} glasses`), fh !== "none" && (fh === "stubble" ? "stubble" : `a ${fh}`), s.freckles && "freckles"].filter(Boolean).join(", ");
  const tie = s.tie && (s.print === "suit and tie" || s.print === "shirt and tie") ? ` and a ${s.tie} tie` : "";
  const top = s.print === "plain" ? `a ${s.torso} top` : s.print === "initial" ? `a ${s.torso} top with a ${s.printColor} "${(s.initial || s.name[0] || "W").toUpperCase()}"` : `a ${s.torso} ${s.print} printed in ${s.printColor}${tie}`;
  return `${s.skin} skin, ${hair}, a ${s.face} face${extras ? ` with ${extras}` : ""}, ${top}, ${s.print === "dress" ? "a long dress" : `${s.legs} legs`}${s.shoes ? `, ${s.shoes} shoes` : ""}${s.accessory !== "none" ? `, holding a ${s.accessory}` : ""}${s.cape ? `, a ${s.cape} cape` : ""}`;
}

export interface FigurePart {
  part: string;
  name: string;
  color: string;
  note?: string;
}

/** The exact parts for the print shop: real hair or hat piece, plain head and torso to print on, legs. */
export function figureParts(s: FigureSpec): FigurePart[] {
  const piece = hairPiece(s.hair);
  const arms = s.arms ?? s.torso;
  const legs = s.print === "dress" ? s.torso : s.legs;
  const out: FigurePart[] = [];
  if (piece.part) out.push({ part: piece.part, name: piece.ldraw ?? piece.label, color: s.hairColor });
  out.push({ part: BODY_PARTS.head.part, name: BODY_PARTS.head.ldraw, color: s.skin, note: "printed face" });
  if (facialHairOf(s) === "long beard") out.push({ part: BEARD_PART.part, name: BEARD_PART.ldraw, color: s.hairColor });
  out.push(
    { part: BODY_PARTS.torso.part, name: BODY_PARTS.torso.ldraw, color: s.torso, note: s.print === "plain" ? undefined : "printed front and back" },
    { part: BODY_PARTS.armLeft.part, name: BODY_PARTS.armLeft.ldraw, color: arms, note: armsPrinted(s) ? "printed sleeve" : undefined },
    { part: BODY_PARTS.armRight.part, name: BODY_PARTS.armRight.ldraw, color: arms, note: armsPrinted(s) ? "printed sleeve" : undefined },
    { part: BODY_PARTS.hand.part, name: `${BODY_PARTS.hand.ldraw} (x2)`, color: s.gloves ?? s.skin },
    { part: BODY_PARTS.hips.part, name: BODY_PARTS.hips.ldraw, color: legs, note: s.print === "plain" ? undefined : "printed front" },
    { part: BODY_PARTS.legLeft.part, name: BODY_PARTS.legLeft.ldraw, color: legs, note: "printed front, sides and back" },
    { part: BODY_PARTS.legRight.part, name: BODY_PARTS.legRight.ldraw, color: legs, note: "printed front, sides and back" },
  );
  const item = heldItem(s.accessory);
  if (item) out.push({ part: item.part, name: s.accessory, color: item.color });
  if (s.accessory === "sword and shield") out.push({ part: "3846", name: "shield", color: "flat silver" });
  if (s.cape) out.push({ part: "4524", name: "Minifig Cape", color: s.cape });
  return out;
}

/** Whether the arms carry a print (short sleeves, cuffs, stripes, patches). */
const armsPrinted = (s: FigureSpec) => (!!s.arms && s.arms === s.skin) || ["stripes", "sports top", "space suit", "hoodie", "sweater", "zip jacket", "suit", "suit and tie"].includes(s.print);

export function figureSpecFromNotes(notes: string[] | undefined | null): FigureSpec | null {
  const line = notes?.find((n) => n.startsWith(FIGURE_NOTE));
  if (!line) return null;
  try {
    const r = FigureSpecSchema.safeParse(JSON.parse(line.slice(FIGURE_NOTE.length)));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
