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

const color = z.enum(COLOR_NAMES as [string, ...string[]]);

/** Skin tones the print shop matches (catalog colours). */
export const SKIN_TONES = ["light nougat", "nougat", "dark orange", "reddish brown", "dark brown", "yellow"] as const;
export const HAIR_STYLES = ["short", "long", "curly", "bun", "ponytail", "spiky", "bald", "cap", "beanie", "crown", "wizard hat", "pirate hat", "space helmet", "chef hat", "hard hat"] as const;
export const FACES = ["smile", "grin", "calm", "wink", "surprised", "determined"] as const;
export const PRINTS = ["plain", "stripes", "jacket", "hoodie", "shirt and tie", "dress", "overalls", "armour", "lab coat", "sports top", "heart", "star", "initial"] as const;
export const ACCESSORIES = ["none", "book", "lantern", "torch", "wand", "staff", "sword", "sword and shield", "bow", "spear"] as const;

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

const HAT_OF: Record<FigureSpec["hair"], Fig["hat"]> = {
  short: "hair", long: "long hair", curly: "hair", bun: "hair", ponytail: "long hair", spiky: "hair", bald: "none",
  cap: "cap", beanie: "hood", crown: "crown", "wizard hat": "wizard", "pirate hat": "pirate", "space helmet": "space", "chef hat": "chef hat", "hard hat": "hard hat",
};

/** The engine's figure (colours and shapes only) for the 3D view and the parts list. */
export function figureToFig(s: FigureSpec): Fig {
  return {
    skin: s.skin,
    torso: s.torso,
    trim: s.print === "plain" ? undefined : s.printColor,
    legs: s.print === "dress" ? s.torso : s.legs,
    hat: HAT_OF[s.hair],
    hatColor: s.hairColor,
    beard: s.beard ? s.hairColor : undefined,
    cape: s.cape ?? undefined,
    hold: s.accessory === "none" ? undefined : s.accessory,
    pose: s.accessory === "none" ? "wave" : "stand",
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
  const hair = s.hair === "bald" ? "no hair" : ["cap", "beanie", "crown", "wizard hat", "pirate hat", "space helmet", "chef hat", "hard hat"].includes(s.hair) ? `a ${s.hairColor} ${s.hair}` : `${s.hairColor} ${s.hair} hair`;
  const extras = [s.glasses && "glasses", s.beard && "a beard", s.freckles && "freckles"].filter(Boolean).join(", ");
  const top = s.print === "plain" ? `a ${s.torso} top` : s.print === "initial" ? `a ${s.torso} top with a ${s.printColor} "${(s.initial || s.name[0] || "W").toUpperCase()}"` : `a ${s.torso} ${s.print} printed in ${s.printColor}`;
  return `${s.skin} skin, ${hair}, a ${s.face} face${extras ? ` with ${extras}` : ""}, ${top}, ${s.print === "dress" ? "a long dress" : `${s.legs} legs`}${s.accessory !== "none" ? `, holding a ${s.accessory}` : ""}${s.cape ? `, a ${s.cape} cape` : ""}`;
}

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
