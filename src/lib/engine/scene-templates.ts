/**
 * Free scene planner (no AI call): reads the prompt for places, characters, creatures and magic,
 * and composes a play scene from the scene builders. Used when no AI key is set and as the fallback.
 * Prompts that closely match one of the hand-designed showcase scenes get that scene.
 */
import { TIERS, type Blueprint, type Op, type Tier } from "./blueprint";
import type { Fig } from "./extras";
import { MONSTER_KINDS, type MonsterKind } from "./creature";
import { KNIGHTS_CASTLE, KNIGHTS_CASTLE_PROMPT, MAGIC_HOUSE, MAGIC_HOUSE_PROMPT, PIRATE_COVE, PIRATE_COVE_PROMPT } from "./showcase";

const has = (p: string, words: string[]) => words.some((w) => new RegExp(`\\b${w}`, "i").test(p));

const W = {
  wizard: ["wizard", "magician", "mage", "sorcer", "witch", "warlock", "enchant"],
  knight: ["knight", "soldier", "guardsm", "warrior", "army of knights"],
  pirate: ["pirate", "sailor", "captain"],
  hero: ["hero", "prince", "princess", "king", "queen", "adventurer", "explorer"],
  dragon: ["dragon", "wyvern"],
  monster: ["monster", "ogre", "troll", "goblin", "golem", "yeti", "robot", "giant", "beast", "creature", "minotaur", "alien", "zombie"],
  castle: ["castle", "fortress", "fort", "citadel", "keep"],
  house: ["house", "cottage", "home", "hut", "cabin", "shop", "inn", "tavern", "school", "manor", "mansion"],
  tower: ["tower", "lighthouse", "spire"],
  ship: ["ship", "boat", "galleon", "sail"],
  island: ["island", "beach", "cove", "shore", "sea", "ocean", "lagoon"],
  magic: ["magic", "spell", "enchant", "potion", "crystal", "wizard", "witch"],
  army: ["army", "armies", "squad", "troop", "band of", "crew", "guards", "legion", "horde"],
  forest: ["forest", "wood", "tree", "jungle", "garden", "park"],
  treasure: ["treasure", "gold", "chest", "loot"],
  fire: ["fire", "flame", "burn", "camp"],
};

const NUMS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, a: 1, an: 1 };
function countOf(p: string, words: string[], dflt: number) {
  const m = p.toLowerCase().match(new RegExp(`\\b(\\d+|two|three|four|five|six|seven|eight|nine|ten|twelve)\\s+(?:\\w+\\s+)?(?:${words.join("|")})`));
  if (!m) return dflt;
  return Math.min(12, Math.max(1, Number(m[1]) || NUMS[m[1]] || dflt));
}

const SHOWCASES: { prompt: string; bp: Blueprint; keys: (keyof typeof W)[] }[] = [
  { prompt: MAGIC_HOUSE_PROMPT, bp: MAGIC_HOUSE, keys: ["wizard", "house", "dragon", "hero"] },
  { prompt: PIRATE_COVE_PROMPT, bp: PIRATE_COVE, keys: ["pirate", "ship", "island", "treasure"] },
  { prompt: KNIGHTS_CASTLE_PROMPT, bp: KNIGHTS_CASTLE, keys: ["castle", "knight", "hero"] },
];

/** Which scene words the prompt uses (empty when it is a plain object like "a red car"). */
export function sceneWords(prompt: string) {
  // "monster truck" is a truck, not a monster
  const p = prompt.replace(/\bmonster (truck|jam|car)s?\b/gi, "big-wheel $1");
  return (Object.keys(W) as (keyof typeof W)[]).filter((k) => has(p, W[k]));
}

export function isScenePrompt(prompt: string) {
  const w = sceneWords(prompt);
  const people = w.some((k) => ["wizard", "knight", "pirate", "hero", "monster"].includes(k));
  const place = w.some((k) => ["castle", "house", "tower", "ship", "island"].includes(k));
  return people || (place && w.length >= 2) || w.includes("dragon") && w.length >= 2;
}

const wizardFig: Fig = { torso: "dark purple", trim: "pearl gold", legs: "dark purple", hat: "wizard", hatColor: "dark purple", beard: "white", cape: "dark blue", hold: "wand", magic: "trans light blue", pose: "cast" };
const knightFig: Fig = { torso: "flat silver", trim: "dark blue", legs: "dark gray", hat: "helmet", hatColor: "flat silver", hold: "sword and shield", pose: "stand" };
const pirateFig: Fig = { torso: "white", trim: "red", legs: "dark blue", hat: "pirate", hatColor: "black", hold: "sword", pose: "stand" };
const heroFig: Fig = { torso: "flat silver", trim: "red", legs: "dark gray", hat: "hair", hair: "62810", hatColor: "reddish brown", cape: "red", hold: "sword and shield", pose: "attack" };
const VARY: Record<string, Partial<Fig>[]> = {
  wizard: [
    { hatColor: "dark purple", torso: "dark purple", magic: "trans light blue" },
    { hatColor: "dark blue", torso: "dark blue", legs: "dark blue", magic: "trans purple", hold: "staff", pose: "stand" },
    { hatColor: "dark red", torso: "dark red", legs: "black", cape: "black", magic: "trans neon green" },
    { hatColor: "black", torso: "black", cape: "dark purple", magic: "trans orange", hold: "staff", pose: "stand" },
    { hatColor: "dark green", torso: "dark green", legs: "dark green", cape: "dark brown", magic: "trans neon green" },
    { hatColor: "medium lavender", torso: "medium lavender", cape: "dark purple", magic: "trans dark pink", hold: "staff", pose: "stand" },
  ],
  knight: [{ pose: "attack" }, { hold: "spear", cape: "dark blue", hair: "3896", hatColor: "flat silver" }, { hold: "bow", hair: "87991", hatColor: "dark brown" }, { cape: "dark blue", pose: "attack", hair: "4503", hatColor: "flat silver" }],
  pirate: [{ pose: "attack" }, { torso: "red", trim: "white", hat: "hair", hair: "87991", hatColor: "dark brown", hold: "lantern", pose: "wave" }, { torso: "dark blue", trim: "white", hat: "cap", hatColor: "red", hold: "spear", beard: "dark brown" }],
};

/** Compose a scene from the words in the prompt, or null if the prompt is not a scene. */
export function sceneBlueprint(prompt: string, tier: Tier): Blueprint | null {
  if (!isScenePrompt(prompt)) return null;
  const words = sceneWords(prompt);
  const S = TIERS[tier].maxX;
  // a near match with a showcase scene (and room for it) gets the hand-designed version
  if (S >= 32) {
    const best = SHOWCASES.map((s) => ({ s, n: s.keys.filter((k) => words.includes(k)).length })).sort((a, b) => b.n - a.n)[0];
    if (best.n >= 3 || prompt.trim().toLowerCase() === best.s.prompt.toLowerCase()) return best.s.bp;
  }
  const ops: Op[] = [];
  const isl = words.includes("island") || words.includes("ship");
  const plate = S >= 32 ? 32 : 16;
  const span = Math.min(S, plate);
  const big = span >= 24;

  // ---- the main structure at the back ----
  let backDepth = 0;
  if (words.includes("ship") && big) {
    ops.push({ op: "ship", x: 1, y: 1, facing: "+x", hull: "reddish brown", trim: "dark brown", deck: "tan", sail: words.includes("pirate") ? "black" : "white", flag: words.includes("pirate") ? "black" : "red", label: "Ship", g: "ship" });
    backDepth = 9;
  } else if (words.includes("castle") && big) {
    const w = Math.min(16, span - 8);
    ops.push(
      { op: "wall", x0: 2, y0: 1, x1: 2 + w, y1: 1, height: 6, color: "light gray", top: "dark gray", label: "Back wall", g: "walls" },
      { op: "wall", x0: 2, y0: 1, x1: 2, y1: 10, height: 6, color: "light gray", top: "dark gray", label: "Side wall", g: "walls" },
      { op: "wall", x0: 2 + w - 1, y0: 1, x1: 2 + w - 1, y1: 10, height: 6, color: "light gray", top: "dark gray", label: "Side wall", g: "walls" },
      { op: "wall", x0: 2, y0: 10, x1: 2 + w, y1: 10, height: 6, color: "light gray", top: "dark gray", gate: Math.floor(w / 2) - 2, label: "Gate wall", g: "gate" },
    );
    for (const [cx, cy] of [[3, 2], [2 + w, 2], [3, 11], [2 + w, 11]]) ops.push({ op: "tower", cx, cy, r: 2.5, height: 9, wall: "light gray", roof: "dark gray", top: "battlements", flag: "dark blue", label: "Tower", g: "towers" });
    backDepth = 14;
  } else if (has(prompt, ["princess", "rapunzel", "maiden"]) && !words.includes("house")) {
    // a fairy-tale tower for the princess, her window facing the front
    ops.push({ op: "tower", cx: big ? 6 : 4, cy: big ? 6 : 4, r: big ? 3.5 : 2.5, height: big ? 13 : 10, wall: "light gray", roof: has(prompt, ["blue"]) ? "dark blue" : "dark red", top: "cone", window: "white", glass: "trans light blue", face: "+y", flag: "bright pink", label: "Princess tower", g: "tower" });
    ops.push({ op: "figure", x: big ? 6 : 4, y: big ? 12 : 8, facing: "+y", label: "Princess", g: "princess", fig: { torso: "bright pink", trim: "pearl gold", legs: "bright pink", hat: "long hair", hair: "92083", hatColor: "yellow", pose: "wave" } });
    backDepth = big ? 11 : 8;
  } else if (words.includes("house") || words.includes("tower") || words.includes("wizard") || !big) {
    const w = big ? 10 : 8, d = big ? 8 : 6;
    const magic = words.includes("magic");
    if (words.includes("house") || !words.includes("tower"))
      ops.push({ op: "building", x: 1, y: 1, w, d, floors: big ? 2 : 1, wall: magic ? "light gray" : "white", trim: magic ? "dark gray" : "tan", roof: magic ? "dark blue" : "dark red", door: "+y", window: magic ? "dark purple" : "dark green", glass: magic ? "trans yellow" : "trans light blue", label: "House", g: "house" });
    if (words.includes("tower") || (magic && big))
      ops.push({ op: "tower", cx: w + 5, cy: 4.5, r: big ? 3 : 2, height: big ? 12 : 8, wall: "tan", roof: magic ? "dark purple" : "dark red", top: "cone", window: "dark purple", glass: "trans purple", label: "Tower", g: "tower" });
    backDepth = d + 3;
  }
  if (isl && big) ops.unshift({ op: "hill", cx: span - 8, cy: span - 9, rx: 7, ry: 8, height: 2, color: "tan", label: "Island", g: "island" });

  // ---- characters in front ----
  const front = Math.min(span - 4, backDepth + 2);
  const side = words.includes("pirate") ? "pirate" : words.includes("knight") ? "knight" : words.includes("wizard") ? "wizard" : null;
  if (side) {
    const fig = side === "pirate" ? pirateFig : side === "knight" ? knightFig : wizardFig;
    const dflt = words.includes("army") ? (big ? 6 : 4) : 3;
    const nouns = side === "pirate" ? ["pirates?", "sailors?", "crew"] : side === "knight" ? ["knights?", "soldiers?", "guards?"] : ["wizards?", "magicians?", "mages?", "witch(?:es)?", "sorcerers?"];
    const count = Math.min(big ? 9 : 4, countOf(prompt, nouns, dflt));
    ops.push({ op: "army", x: 2, y: front, facing: "+x", count, perRow: 3, fig, vary: VARY[side], label: side === "pirate" ? "Crew" : side === "knight" ? "Knights" : "Magicians", g: "army" });
  }
  if (words.includes("magic") && big)
    ops.push(
      { op: "prop", t: "spell bolt", x: 10, y: front, color: "trans light blue", g: "spells" },
      { op: "prop", t: "spell orb", x: 11, y: front + 4, color: "trans purple", color2: "trans dark pink", g: "spells" },
      { op: "prop", t: "crystal cluster", x: span - 4, y: 2, color: "trans purple", color2: "trans light blue", g: "spells" },
    );
  if (words.includes("dragon") && big)
    ops.push({ op: "dragon", x: span - 17, y: Math.max(front - 1, span - 17), facing: "-x", body: has(prompt, ["green"]) ? "dark green" : "dark red", belly: "dark orange", wings: "dark orange", horns: "pearl gold", eyes: "trans yellow", fire: true, label: "Dragon", g: "dragon" });
  // a monster faces the hero from the right, in front of everything
  let monsterAt: [number, number] | null = null;
  if (words.includes("monster")) {
    const p = prompt.toLowerCase();
    const kind = (MONSTER_KINDS.find((k) => k !== "monster" && p.includes(k)) ?? "monster") as MonsterKind;
    // facing -x the creature takes 8 studs across and 10 deep
    const mx = big ? span - 15 : span - 8, my = big ? Math.min(span - 11, front + 1) : 6;
    monsterAt = [mx, my];
    ops.push({ op: "monster", x: mx, y: my, facing: "-x", kind, label: kind === "monster" ? "The monster" : `The ${kind}`, g: "monster" });
  }
  if (words.includes("hero")) {
    const hx = monsterAt ? Math.max(1, monsterAt[0] - 3) : big ? Math.min(span - 3, 14) : span - 3;
    const hy = monsterAt ? monsterAt[1] + 4 : span - 4;
    ops.push({ op: "figure", x: hx, y: hy, facing: monsterAt ? "+x" : "-y", label: has(prompt, ["prince"]) ? "Prince" : "Hero", g: "hero", fig: has(prompt, ["king", "queen"]) ? { ...heroFig, hat: "crown", hair: "71015", hatColor: "pearl gold", torso: "dark blue", trim: "pearl gold", hold: "staff", pose: "wave" } : has(prompt, ["prince"]) ? { ...heroFig, torso: "dark blue", trim: "pearl gold", hat: "crown", hair: "71015", hatColor: "pearl gold" } : heroFig });
  }

  // ---- details ----
  if (words.includes("treasure")) ops.push({ op: "prop", t: "chest", x: span - 6, y: span - 6, color: "reddish brown", g: "details" });
  if (words.includes("fire")) ops.push({ op: "prop", t: "campfire", x: span - 9, y: span - 4, g: "details" });
  const tree = isl ? "palm tree" : "pine tree";
  ops.push({ op: "prop", t: tree, x: span - 3, y: big ? 12 : 1, color: isl ? "green" : "dark green", g: "details" });
  ops.push({ op: "prop", t: isl ? "palm tree" : "round tree", x: 0, y: span - 4, color: "bright green", g: "details" });
  if (!isl) ops.push({ op: "prop", t: "flowers", x: 3, y: span - 2, color: "yellow", g: "details" });
  if (backDepth && !words.includes("ship")) ops.push({ op: "prop", t: "torch stand", x: 1, y: backDepth - 1, color: "dark gray", g: "details" });

  const names = words.filter((w) => ["castle", "house", "tower", "ship", "island", "dragon", "monster"].includes(w));
  const heroName = has(prompt, ["prince"]) ? "The Prince" : side ? `${side.charAt(0).toUpperCase()}${side.slice(1)}s` : "Adventure";
  return {
    title: heroName + (names[0] ? ` and the ${names[0]}` : " scene"),
    summary: `A play scene built from the free template library: ${words.join(", ")}.`,
    baseplate: { size: plate as 16 | 32, color: isl ? "medium blue" : "green" },
    ops,
  };
}
