/**
 * Hand-designed showcase scenes (designed by Claude in the workspace, no API calls). They prove the
 * scene engine end to end and double as worked examples for the live AI designer's prompt.
 */
import type { Blueprint } from "./blueprint";
import type { Fig } from "./extras";

const wizard: Fig = { torso: "dark purple", trim: "pearl gold", legs: "dark purple", hat: "wizard", hatColor: "dark purple", beard: "white", cape: "dark blue", hold: "staff", magic: "trans light blue", pose: "stand" };

export const MAGIC_HOUSE_PROMPT =
  "A magical house with spells and an army of magicians that guard it and there's the hero with his dragon that needs to defeat them";

export const MAGIC_HOUSE: Blueprint = {
  title: "The Wizards' Keep",
  summary:
    "A two-storey stone wizard house with a gable roof, a tall round spell tower with a glowing orb, six robed magicians guarding the door with staffs and wands, and a hero with a red cape riding out beside his dragon, which breathes fire at the guards.",
  baseplate: { size: 32, color: "green" },
  ops: [
    { op: "building", x: 1, y: 2, w: 12, d: 8, floors: 2, wall: "light gray", trim: "dark gray", roof: "dark blue", door: "+y", window: "dark purple", glass: "trans yellow", label: "Wizard house", g: "house" },
    { op: "tower", cx: 20, cy: 5.5, r: 3, height: 13, wall: "tan", roof: "dark purple", top: "cone", window: "dark purple", glass: "trans purple", face: "+y", label: "Spell tower", g: "tower" },
    { op: "path", x0: 5, y0: 10, x1: 7, y1: 13, color: "dark tan", g: "garden" },
    { op: "prop", t: "torch stand", x: 3, y: 11, color: "dark gray", g: "garden" },
    { op: "prop", t: "torch stand", x: 10, y: 11, color: "dark gray", g: "garden" },
    { op: "prop", t: "pine tree", x: 26, y: 11, color: "dark green", g: "garden" },
    { op: "prop", t: "round tree", x: 0, y: 27, color: "bright green", g: "garden" },
    { op: "prop", t: "bush", x: 14, y: 9, color: "green", g: "garden" },
    { op: "prop", t: "crystal cluster", x: 16, y: 11, color: "trans purple", color2: "trans light blue", g: "garden" },
    { op: "prop", t: "crystal cluster", x: 28, y: 2, color: "trans light blue", color2: "trans purple", g: "garden" },
    { op: "prop", t: "cauldron", x: 1, y: 13, color: "trans neon green", g: "garden" },
    { op: "prop", t: "mushroom", x: 3, y: 29, color: "red", g: "garden" },
    { op: "prop", t: "flowers", x: 12, y: 13, color: "medium lavender", g: "garden" },
    { op: "prop", t: "flowers", x: 3, y: 13, color: "yellow", g: "garden" },
    {
      op: "army", x: 7, y: 15, facing: "+x", count: 6, perRow: 3, label: "Magician army", g: "army",
      fig: { ...wizard, pose: "cast", hold: "wand", magic: "trans light blue" },
      vary: [
        { hatColor: "dark purple", torso: "dark purple", legs: "dark purple", magic: "trans light blue", hold: "wand", pose: "cast" },
        { hatColor: "dark blue", torso: "dark blue", legs: "dark blue", cape: "dark purple", magic: "trans purple", hold: "staff", pose: "stand" },
        { hatColor: "dark red", torso: "dark red", legs: "black", cape: "black", magic: "trans neon green", hold: "wand", pose: "cast", beard: "light gray" },
        { hatColor: "black", torso: "black", legs: "dark purple", cape: "dark purple", magic: "trans orange", hold: "staff", pose: "stand", trim: "flat silver" },
        { hatColor: "dark green", torso: "dark green", legs: "dark green", cape: "dark brown", magic: "trans neon green", hold: "wand", pose: "cast" },
        { hatColor: "medium lavender", torso: "medium lavender", legs: "dark purple", cape: "dark purple", magic: "trans dark pink", hold: "staff", pose: "stand", beard: "light gray" },
      ],
    },
    { op: "prop", t: "spell bolt", x: 10, y: 14, color: "trans light blue", g: "spells" },
    { op: "prop", t: "spell bolt", x: 10, y: 21, color: "trans neon green", g: "spells" },
    { op: "prop", t: "spell orb", x: 11, y: 23, color: "trans purple", color2: "trans dark pink", g: "spells" },
    { op: "dragon", x: 14, y: 15, facing: "-x", body: "dark red", belly: "dark orange", wings: "dark orange", horns: "pearl gold", eyes: "trans yellow", fire: true, label: "The dragon", g: "dragon" },
    { op: "figure", x: 13, y: 25, facing: "-y", label: "The hero", g: "hero", fig: { torso: "flat silver", trim: "red", legs: "dark gray", hat: "hair", hatColor: "reddish brown", cape: "red", hold: "sword and shield", pose: "attack" } },
  ],
};


const pirate: Fig = { torso: "white", trim: "red", legs: "dark blue", hat: "pirate", hatColor: "black", hold: "sword", pose: "stand" };

export const PIRATE_COVE_PROMPT = "A pirate ship anchored by a tropical island with palm trees, a treasure chest and a pirate crew";

export const PIRATE_COVE: Blueprint = {
  title: "Treasure Cove",
  summary:
    "A two-masted-style pirate ship with a black skull-and-crossbones sail, gun ports and a lantern-lit stern castle, anchored beside a sandy island with palm trees, a campfire and a buried treasure chest, guarded by the captain and his crew.",
  baseplate: { size: 32, color: "medium blue" },
  ops: [
    { op: "hill", cx: 22.5, cy: 15.5, rx: 9, ry: 12, height: 3, color: "tan", label: "Sandy island", g: "island" },
    { op: "hill", cx: 24, cy: 13, rx: 3.5, ry: 4, height: 5, color: "dark gray", top: "bright green", label: "Rocky hill", g: "island" },
    { op: "ship", x: 2, y: 6, facing: "+y", hull: "reddish brown", trim: "dark brown", deck: "tan", sail: "black", mark: "white", flag: "black", label: "Pirate ship", g: "ship" },
    { op: "prop", t: "palm tree", x: 19, y: 7, color: "green", g: "island" },
    { op: "prop", t: "palm tree", x: 27, y: 9, color: "bright green", g: "island" },
    { op: "prop", t: "palm tree", x: 18, y: 22, color: "green", g: "island" },
    { op: "prop", t: "chest", x: 25, y: 21, color: "reddish brown", g: "treasure" },
    { op: "prop", t: "campfire", x: 20, y: 17, g: "treasure" },
    { op: "prop", t: "barrel", x: 16, y: 13, color: "reddish brown", g: "treasure" },
    { op: "prop", t: "rock", x: 28, y: 18, color: "dark gray", g: "island" },
    { op: "prop", t: "flowers", x: 22, y: 25, color: "yellow", g: "island" },
    { op: "prop", t: "barrel", x: 3, y: 13, color: "reddish brown", g: "ship" },
    { op: "figure", x: 4, y: 8, facing: "+y", label: "The captain", g: "crew", fig: { torso: "dark red", trim: "pearl gold", legs: "black", hat: "pirate", hatColor: "black", beard: "black", hold: "sword", pose: "attack" } },
    { op: "figure", x: 6, y: 18, facing: "+x", g: "crew", fig: { ...pirate, hold: "spear" } },
    {
      op: "army", x: 21, y: 19, facing: "-x", count: 3, perRow: 3, label: "Pirate crew", g: "crew",
      fig: pirate,
      vary: [
        { torso: "white", trim: "red", hat: "pirate", hold: "sword", pose: "attack" },
        { torso: "red", trim: "white", hat: "hair", hatColor: "dark brown", hold: "lantern", pose: "wave" },
        { torso: "dark blue", trim: "white", hat: "cap", hatColor: "red", hold: "spear", pose: "stand", beard: "dark brown" },
      ],
    },
  ],
};

const knight: Fig = { torso: "flat silver", trim: "dark blue", legs: "dark gray", hat: "helmet", hatColor: "flat silver", hold: "sword and shield", pose: "stand" };

export const KNIGHTS_CASTLE_PROMPT = "A knights' castle with towers, a gate, a king and knights defending it against a black knight";

export const KNIGHTS_CASTLE: Blueprint = {
  title: "Lionguard Castle",
  summary:
    "A grey stone castle with four battlement towers, crenellated walls and a gate, a royal banner hall inside, the king at the gate with his blue knights lined up in front, and a black knight's raiding party arriving down the road.",
  baseplate: { size: 32, color: "green" },
  ops: [
    { op: "wall", x0: 3, y0: 3, x1: 18, y1: 3, height: 7, color: "light gray", top: "dark gray", label: "Back wall", g: "walls" },
    { op: "wall", x0: 3, y0: 3, x1: 3, y1: 18, height: 7, color: "light gray", top: "dark gray", label: "Side wall", g: "walls" },
    { op: "wall", x0: 17, y0: 3, x1: 17, y1: 18, height: 7, color: "light gray", top: "dark gray", label: "Side wall", g: "walls" },
    { op: "wall", x0: 3, y0: 17, x1: 18, y1: 17, height: 7, color: "light gray", top: "dark gray", gate: 6, gateColor: "dark gray", label: "Gate wall", g: "gate" },
    { op: "tower", cx: 4, cy: 4, r: 2.5, height: 11, wall: "light gray", roof: "dark gray", top: "battlements", flag: "dark blue", label: "Corner tower", g: "towers" },
    { op: "tower", cx: 18, cy: 4, r: 2.5, height: 11, wall: "light gray", roof: "dark gray", top: "battlements", flag: "dark blue", label: "Corner tower", g: "towers" },
    { op: "tower", cx: 4, cy: 18, r: 2.5, height: 11, wall: "light gray", roof: "dark gray", top: "battlements", flag: "dark blue", label: "Corner tower", g: "towers" },
    { op: "tower", cx: 18, cy: 18, r: 2.5, height: 11, wall: "light gray", roof: "dark gray", top: "battlements", flag: "dark blue", label: "Corner tower", g: "towers" },
    { op: "building", x: 7, y: 6, w: 8, d: 6, floors: 1, wall: "tan", trim: "dark tan", roof: "dark blue", door: "+y", window: "dark brown", glass: "trans yellow", label: "Great hall", g: "hall" },
    { op: "path", x0: 10, y0: 20, x1: 11, y1: 29, color: "dark tan", g: "road" },
    { op: "prop", t: "torch stand", x: 8, y: 20, color: "dark gray", g: "road" },
    { op: "prop", t: "torch stand", x: 13, y: 20, color: "dark gray", g: "road" },
    { op: "prop", t: "pine tree", x: 25, y: 4, color: "dark green", g: "trees" },
    { op: "prop", t: "pine tree", x: 28, y: 10, color: "dark green", g: "trees" },
    { op: "prop", t: "round tree", x: 1, y: 26, color: "bright green", g: "trees" },
    { op: "prop", t: "bush", x: 22, y: 14, color: "green", g: "trees" },
    { op: "prop", t: "rock", x: 26, y: 27, color: "dark gray", g: "trees" },
    { op: "prop", t: "fence", x: 24, y: 19, color: "reddish brown", g: "trees" },
    { op: "figure", x: 10, y: 14, facing: "+y", label: "The king", g: "king", fig: { torso: "dark blue", trim: "pearl gold", legs: "dark blue", hat: "crown", hatColor: "pearl gold", beard: "light gray", cape: "red", hold: "staff", pose: "wave" } },
    { op: "army", x: 6, y: 22, facing: "+y", count: 4, perRow: 2, label: "Blue knights", g: "knights", fig: knight, vary: [{ hold: "sword and shield", pose: "attack" }, { hold: "spear", cape: "dark blue" }, { hold: "bow" }, { hold: "sword and shield", cape: "dark blue", pose: "attack" }] },
    { op: "army", x: 22, y: 23, facing: "-x", count: 3, perRow: 3, label: "Black knight's raiders", g: "raiders", fig: { torso: "black", trim: "dark red", legs: "black", hat: "helmet", hatColor: "black", cape: "dark red", hold: "sword and shield", pose: "attack" }, vary: [{ hold: "sword and shield" }, { hold: "spear", cape: "black" }, { hold: "torch", pose: "stand" }] },
  ],
};
