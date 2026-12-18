/**
 * The shop catalog: ready-made sets (designed once by our free template designer, so no AI cost per
 * order), ready-made characters (public-domain and Wishbrick originals) and gift cards.
 * Assumptions (labelled, easy to change): set names and groups are ours; prices follow the kit sizes;
 * gift cards come in four amounts.
 */
import gallery from "./gallery.json";
import { FIGURE_PRESETS } from "./figure-presets";
import { FIGURE_PRICE_CENTS } from "./figure";
import { KIT_PRICES } from "./pricing";
import type { Tier } from "./engine/blueprint";

export type SetGroup = "adventure" | "play" | "detail" | "celebrate";

export const SET_GROUPS: Record<SetGroup, { label: string; blurb: string }> = {
  adventure: { label: "Adventure sets", blurb: "Castles, pirates and magic, with a whole cast of figures." },
  play: { label: "Play sets", blurb: "Busy places to build, play in and rebuild." },
  detail: { label: "Detail sets", blurb: "Landmarks and display models with lots of small parts." },
  celebrate: { label: "Celebrations", blurb: "For birthdays, holidays and the people you love." },
};

const META: Record<string, { name: string; group: SetGroup; tag?: string }> = {
  "wizards-keep": { name: "The Wizards' Keep", group: "adventure", tag: "New" },
  castle: { name: "Lionguard Castle", group: "adventure", tag: "Best seller" },
  "treasure-cove": { name: "Treasure Cove", group: "adventure" },
  stadium: { name: "Matchday Stadium", group: "play", tag: "Best seller" },
  "fire-station": { name: "Fire Station", group: "play" },
  farm: { name: "Red Barn Farm", group: "play" },
  "city-street": { name: "City Street", group: "play" },
  "rocket-launch": { name: "Launch Pad", group: "play" },
  lighthouse: { name: "Island Lighthouse", group: "detail" },
  "iron-tower": { name: "Iron Tower", group: "detail" },
  pagoda: { name: "Garden Pagoda", group: "detail" },
  "birthday-cake": { name: "Birthday Cake", group: "celebrate", tag: "Gift idea" },
};

export interface ShopSet {
  slug: string;
  name: string;
  group: SetGroup;
  tag?: string;
  prompt: string;
  tier: Tier;
  pieces: number;
  cents: number;
  image: string;
}

export const SETS: ShopSet[] = gallery.map((g) => {
  const m = META[g.slug] ?? { name: g.title, group: "play" as SetGroup };
  const tier = g.tier as Tier;
  return { slug: g.slug, name: m.name, group: m.group, tag: m.tag, prompt: g.prompt, tier, pieces: g.pieces, cents: KIT_PRICES[tier].cents, image: `/gallery/${g.slug}.png` };
});

export const setBySlug = (slug: string) => SETS.find((s) => s.slug === slug) ?? null;
export const setsIn = (group: SetGroup) => SETS.filter((s) => s.group === group);

export const CHARACTERS = FIGURE_PRESETS.map((p) => ({ id: p.id, name: p.spec.name, group: p.group, blurb: p.blurb, spec: p.spec, cents: FIGURE_PRICE_CENTS }));
export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id) ?? null;

export const GIFT_AMOUNTS = [2500, 5000, 7500, 10000] as const;
export const GIFT_STYLES = [
  { id: "stars", label: "Blue sky", bg: "from-wish-400 to-wish-600", ink: "text-white", hills: "day" },
  { id: "party", label: "Sunset", bg: "from-sun-300 via-coral-400 to-coral-600", ink: "text-ink-900", hills: "clay" },
  { id: "sunny", label: "Sunny", bg: "from-sun-200 to-sun-400", ink: "text-ink-900", hills: "clay" },
  { id: "mint", label: "Meadow", bg: "from-wish-200 to-mint-300", ink: "text-ink-900", hills: "day" },
] as const;
export type GiftStyle = (typeof GIFT_STYLES)[number]["id"];

/** A shareable "look" link that opens the figure page ready to order (same format as the figure builder's share link). */
export function lookParam(spec: unknown) {
  const b64 = typeof window === "undefined" ? Buffer.from(JSON.stringify(spec)).toString("base64") : btoa(JSON.stringify(spec));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
