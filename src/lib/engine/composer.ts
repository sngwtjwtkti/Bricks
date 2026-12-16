/**
 * Free planner for everyday subjects (no AI call): sports venues, farms, streets, fire and police
 * stations, airports, space launches, race tracks, zoos, and single vehicles, aircraft and animals.
 * It reads the prompt for the place, the subject, colours and counts, and lays out a real build
 * from the stadium / vehicle / aircraft / rocket / animal builders plus the scene builders.
 * Returns null when the prompt names nothing it knows, so the older planners can try.
 */
import { TIERS, type Blueprint, type Op, type Tier } from "./blueprint";
import { buildModel } from "./build";
import type { Fig } from "./extras";
import { Design } from "./design";
import { ANIMALS, AIRCRAFT, VEHICLE_KINDS, applyMoreOp } from "./scene-more";

/** Where an animal really reaches, relative to its x/y, so pens never overlap. */
function animalBox(species: Animal, facing: "+x" | "-x"): { x0: number; x1: number; y0: number; y1: number } {
  const d = new Design();
  applyMoreOp(d, { op: "animal", species, x: 0, y: 0, facing } as never, { n: 1 });
  const pts = [...d.cells.keys()].map((k) => k.split(",").map(Number));
  for (const e of d.elements) pts.push([e.x, e.y], [e.x + e.w - 1, e.y + e.d - 1]);
  return { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) };
}

type Vehicle = (typeof VEHICLE_KINDS)[number];
type Animal = (typeof ANIMALS)[number];
type Aircraft = (typeof AIRCRAFT)[number];

// a word, or its plural, as a whole word ("cat" must not match "cathedral")
const has = (p: string, words: string[]) => words.some((w) => new RegExp(`\\b${w}(s|es)?(?![a-z])`, "i").test(p));

/** Prompt words for each vehicle, aircraft and animal, longest names first so "fire truck" beats "truck". */
const VEHICLE_WORDS: [Vehicle, string[]][] = [
  ["fire truck", ["fire truck", "fire engine", "firetruck"]],
  ["garbage truck", ["garbage truck", "rubbish truck", "bin lorry", "trash truck", "dump truck"]],
  ["ice cream van", ["ice cream", "ice-cream"]],
  ["school bus", ["school bus"]],
  ["police car", ["police car", "cop car", "patrol car", "police"]],
  ["race car", ["race car", "racecar", "racing car", "formula", "go-kart", "kart"]],
  ["sports car", ["sports car", "supercar", "ferrari", "lambo", "porsche", "convertible", "roadster"]],
  ["ambulance", ["ambulance"]],
  ["taxi", ["taxi", "cab"]],
  ["jeep", ["jeep", "safari car", "off-road", "offroad", "4x4", "buggy"]],
  ["tractor", ["tractor"]],
  ["bus", ["bus", "coach"]],
  ["van", ["van", "camper", "delivery"]],
  ["truck", ["truck", "lorry", "pickup"]],
  ["car", ["car", "automobile", "vehicle", "sedan", "hatchback"]],
];
const AIRCRAFT_WORDS: [Aircraft, string[]][] = [
  ["helicopter", ["helicopter", "chopper", "heli"]],
  ["airliner", ["airliner", "jumbo", "passenger plane", "jetliner", "747", "airbus", "boeing"]],
  ["jet", ["jet", "fighter"]],
  ["plane", ["plane", "airplane", "aeroplane", "aircraft", "biplane"]],
];
const ANIMAL_WORDS: [Animal, string[]][] = [
  ["dinosaur", ["dinosaur", "t-rex", "trex", "t rex", "raptor", "dino"]],
  ["elephant", ["elephant", "mammoth"]],
  ["giraffe", ["giraffe"]],
  ["zebra", ["zebra"]],
  ["horse", ["horse", "pony", "unicorn", "donkey"]],
  ["cow", ["cow", "cattle", "bull", "calf", "calves"]],
  ["pig", ["pig", "piglet", "hog"]],
  ["sheep", ["sheep", "lamb"]],
  ["lion", ["lion", "tiger", "leopard", "cheetah"]],
  ["bear", ["bear", "panda", "grizzly"]],
  ["rabbit", ["rabbit", "bunny", "hare"]],
  ["fox", ["fox", "wolf"]],
  ["cat", ["cat", "kitten", "kitty"]],
  ["dog", ["dog", "puppy", "puppies", "doggo", "pup"]],
];

/** Every entry the prompt names, in the order it names them (a longer name hides the shorter one inside it). */
function allOf<T>(p: string, table: [T, string[]][]): T[] {
  const found: { k: T; at: number; end: number }[] = [];
  for (const [k, words] of table)
    for (const w of words) {
      const m = new RegExp(`\\b${w}(s|es)?(?![a-z])`, "i").exec(p);
      if (!m) continue;
      if (found.some((f) => m.index >= f.at && m.index < f.end)) continue;
      found.push({ k, at: m.index, end: m.index + w.length });
      break;
    }
  return [...new Set(found.sort((a, b) => a.at - b.at).map((f) => f.k))];
}

function firstOf<T>(p: string, table: [T, string[]][]): T | null {
  for (const [k, words] of table) if (has(p, words)) return k;
  return null;
}

/** Colour words people use, mapped to the catalog's names. */
const COLOR_WORDS: [string, string[]][] = [
  ["dark red", ["dark red", "maroon", "burgundy", "crimson"]],
  ["dark blue", ["dark blue", "navy"]],
  ["dark green", ["dark green", "forest green"]],
  ["lime", ["lime", "neon green"]],
  ["medium azure", ["light blue", "sky blue", "azure", "teal", "turquoise", "cyan"]],
  ["bright pink", ["pink"]],
  ["dark purple", ["purple", "violet"]],
  ["orange", ["orange"]],
  ["yellow", ["yellow", "gold"]],
  ["red", ["red"]],
  ["blue", ["blue"]],
  ["green", ["green"]],
  ["black", ["black"]],
  ["white", ["white"]],
  ["light gray", ["silver", "grey", "gray"]],
  ["reddish brown", ["brown"]],
  ["tan", ["beige", "tan", "sand"]],
];
/** Colours named in the prompt, in the order they appear. */
export function promptColors(p: string): string[] {
  const found: { c: string; at: number }[] = [];
  let rest = p.toLowerCase();
  for (const [c, words] of COLOR_WORDS)
    for (const w of words) {
      const m = new RegExp(`\\b${w}\\b`).exec(rest);
      if (m) {
        found.push({ c, at: m.index });
        rest = rest.slice(0, m.index) + " ".repeat(w.length) + rest.slice(m.index + w.length);
        break;
      }
    }
  return found.sort((a, b) => a.at - b.at).map((f) => f.c);
}

const NUMS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
function countBefore(p: string, words: string[]): number | null {
  const m = p.toLowerCase().match(new RegExp(`\\b(\\d+|${Object.keys(NUMS).join("|")})\\s+(?:\\w+\\s+)?(?:${words.join("|")})`));
  return m ? Number(m[1]) || NUMS[m[1]] || null : null;
}

// ---------------- people ----------------

const person = (torso: string, legs: string, extra: Partial<Fig> = {}): Fig => ({ torso, legs, hat: "hair", hatColor: "dark brown", pose: "stand", ...extra });
const FIGS = {
  farmer: person("dark green", "dark blue", { hat: "cap", hatColor: "tan" }),
  firefighter: person("black", "black", { trim: "yellow", hat: "fire helmet", hatColor: "white" }),
  police: person("dark blue", "dark blue", { trim: "white", hat: "police hat", hatColor: "black" }),
  pilot: person("white", "black", { trim: "dark blue", hat: "cap", hatColor: "dark blue" }),
  astronaut: person("white", "white", { trim: "orange", hat: "space", hatColor: "white" }),
  driver: person("red", "black", { hat: "helmet", hatColor: "white" }),
  keeper: person("tan", "dark green", { hat: "cap", hatColor: "dark green" }),
  worker: person("orange", "dark blue", { hat: "hard hat", hatColor: "yellow" }),
  walker: [
    person("medium azure", "dark blue", { hat: "long hair", hatColor: "reddish brown", pose: "wave" }),
    person("red", "black", { hat: "hair", hatColor: "black" }),
    person("yellow", "tan", { hat: "cap", hatColor: "blue" }),
    person("white", "dark blue", { hat: "long hair", hatColor: "black" }),
  ],
  chef: person("white", "black", { hat: "chef hat", hatColor: "white" }),
};

// ---------------- building the plan ----------------

interface Plan {
  P: 16 | 32;
  ops: Op[];
  baseplate: string;
}
const plan = (P: 16 | 32, baseplate: string): Plan => ({ P, ops: [], baseplate });

function bp(p: Plan, title: string, summary: string): Blueprint {
  return { title, summary, baseplate: { size: p.P, color: p.baseplate }, ops: p.ops };
}

/** Large kits and medium kits (on a 32 plate) get the full scene; small kits get the hero piece. */
const plateFor = (tier: Tier): 16 | 32 => (tier === "small" ? 16 : 32);

function titleCase(s: string) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function prompted(prompt: string, fallback: string) {
  const t = prompt.trim().replace(/^(please\s+)?(create|make|build|design|give me|i want)\s+(me\s+)?/i, "").replace(/^(a|an|the)\s+/i, "").replace(/[.!?]+$/, "");
  const short = t.length > 0 && t.length <= 48 ? t : fallback;
  return titleCase(short);
}

// ---- venues ----

function stadium(prompt: string, tier: Tier): Blueprint {
  const cols = promptColors(prompt);
  const teamA = cols[0] ?? "red", teamB = cols[1] ?? (teamA === "blue" ? "red" : "blue");
  const basketball = has(prompt, ["basketball", "court"]);
  const P = plateFor(tier);
  const p = plan(P, "green");
  const players = countBefore(prompt, ["player", "players", "footballer"]) ?? (tier === "large" ? 11 : tier === "medium" ? 4 : 1);
  p.ops.push({
    op: "stadium", size: P, sport: basketball ? "basketball" : "football",
    teamA, teamB, players: Math.min(11, players),
    covered: tier === "large" && !has(prompt, ["open", "no roof"]),
    label: "Stadium", g: "stadium",
  });
  return bp(p, prompted(prompt, "Football Stadium"), `A ${basketball ? "basketball arena" : "football stadium"} with stands in team colours, a marked pitch, goals, floodlights and ${Math.min(11, players)} players a side.`);
}

function farm(prompt: string, tier: Tier): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, "green");
  const animals = (ANIMAL_WORDS.filter(([, w]) => has(prompt, w)).map(([a]) => a) as Animal[]).filter((a) => ["cow", "pig", "sheep", "horse", "dog", "cat", "rabbit"].includes(a));
  const herd: Animal[] = animals.length ? animals : ["cow", "pig"];
  if (P === 16) {
    p.ops.push({ op: "vehicle", kind: "tractor", x: 1, y: 1, facing: "+x", label: "Tractor", g: "tractor" });
    p.ops.push({ op: "animal", species: herd[0], x: 1, y: 9, facing: "+x", label: titleCase(herd[0]), g: "animals" });
    p.ops.push({ op: "figure", x: 13, y: 3, facing: "-x", fig: FIGS.farmer, label: "Farmer", g: "farmer" });
    for (const x of [0, 4, 8, 12]) p.ops.push({ op: "prop", t: "fence", x, y: 15, facing: "+y", color: "white", g: "fence" });
    return bp(p, prompted(prompt, "Little Farm"), "A tractor, a farm animal and the farmer behind a white fence.");
  }
  p.ops.push({ op: "building", x: 1, y: 1, w: 10, d: 8, floors: 2, wall: "dark red", trim: "white", roof: "dark gray", roofStyle: "gable", door: "+y", window: "white", label: "Barn", g: "barn" });
  if (!has(prompt, ["no tractor"])) p.ops.push({ op: "vehicle", kind: "tractor", x: 14, y: 2, facing: "+x", label: "Tractor", g: "tractor" });
  p.ops.push({ op: "path", x0: 5, y0: 9, x1: 6, y1: 14, color: "tan", g: "yard" });
  const spots: [number, number, "+x" | "-x"][] = [[1, 16, "+x"], [17, 16, "-x"], [1, 22, "+x"], [17, 22, "-x"]];
  const many = tier === "large" ? 3 : 2;
  for (let i = 0; i < Math.min(many, Math.max(herd.length, 2)); i++) {
    const a = herd[i % herd.length];
    const [x, y, f] = spots[i];
    p.ops.push({ op: "animal", species: a, x, y, facing: f, label: titleCase(a), g: "animals" });
  }
  p.ops.push({ op: "figure", x: 13, y: 11, facing: "+y", fig: FIGS.farmer, label: "Farmer", g: "farmer" });
  for (let x = 0; x + 4 <= P; x += 4) if (x < 12 || x > 16) p.ops.push({ op: "prop", t: "fence", x, y: P - 1, facing: "+y", color: "white", g: "fence" });
  p.ops.push({ op: "prop", t: "round tree", x: 27, y: 10, g: "trees" }, { op: "prop", t: "pine tree", x: 26, y: 1, g: "trees" });
  if (tier === "large") p.ops.push({ op: "prop", t: "flowers", x: 13, y: 26, g: "trees" }, { op: "prop", t: "barrel", x: 11, y: 10, color: "reddish brown", g: "yard" });
  return bp(p, prompted(prompt, "Farm"), `A red barn, a tractor, ${herd.join(" and ")}, the farmer and a white fence round the yard.`);
}

function street(prompt: string, tier: Tier, lead?: Vehicle): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, "dark gray");
  const cols = promptColors(prompt);
  if (P === 16) {
    p.ops.push({ op: "road", x0: 0, y0: 9, x1: 15, y1: 9, g: "road" });
    p.ops.push({ op: "vehicle", kind: lead ?? "car", x: 2, y: 3, facing: "+x", body: cols[0], label: titleCase(lead ?? "car"), g: "car" });
    p.ops.push({ op: "prop", t: "lamp", x: 14, y: 1, g: "street" }, { op: "figure", x: 12, y: 13, facing: "-y", fig: FIGS.walker[0], label: "Walker", g: "people" });
    p.ops.push({ op: "prop", t: "traffic light", x: 0, y: 14, g: "street" });
    return bp(p, prompted(prompt, "City Street"), "A car on a marked road with a street lamp, a traffic light and someone out for a walk.");
  }
  // shops along the back, road in the middle, park strip at the front
  const named = allOf(prompt.toLowerCase(), VEHICLE_WORDS);
  const main: Vehicle = lead && !named.length ? lead : named[0] ?? "bus";
  const second: Vehicle = named[1] ?? (main === "taxi" ? "car" : "taxi");
  // a big vehicle takes a lot of bricks: the shops stay one floor so people and the park still fit
  const bigVehicle = ["bus", "school bus", "fire truck", "garbage truck", "truck"].includes(main);
  const shops: [number, number, string, string][] = [[1, 9, "tan", "dark red"], [11, 8, "medium azure", "dark gray"], [20, 10, "white", "dark blue"]];
  for (const [x, w, wall, roof] of shops) p.ops.push({ op: "building", x, y: 1, w, d: 7, floors: tier === "large" && !bigVehicle ? 2 : 1, wall, trim: "white", roof, roofStyle: "flat", door: "+y", window: "white", label: "Shop", g: `shop${x}` });
  p.ops.push({ op: "road", x0: 0, y0: 15, x1: 31, y1: 15, g: "road" });
  // the vehicles the prompt names, in its order; a bus and a taxi when it names none
  // one lane each side of the centre line, so the line's tiles stay visible
  p.ops.push({ op: "vehicle", kind: main, x: 2, y: 9, facing: "+x", body: cols[0], label: titleCase(main), g: "vehicle1" });
  if (tier === "large") p.ops.push({ op: "vehicle", kind: second, x: 18, y: 17, facing: "-x", body: named[1] ? cols[1] : undefined, label: titleCase(second), g: "vehicle2" });
  p.ops.push({ op: "prop", t: "traffic light", x: 30, y: 9, g: "street" }, { op: "prop", t: "lamp", x: 1, y: 9, g: "street" });
  p.ops.push({ op: "prop", t: "bench", x: 4, y: 28, g: "park" }, { op: "prop", t: "round tree", x: 12, y: 27, g: "park" }, { op: "prop", t: "round tree", x: 26, y: 27, g: "park" });
  p.ops.push({ op: "prop", t: "flowers", x: 18, y: 28, g: "park" });
  const walkers = tier === "large" ? 4 : 2;
  for (let i = 0; i < walkers; i++) p.ops.push({ op: "figure", x: 2 + i * 7, y: 25, facing: "-y", fig: FIGS.walker[i % 4], label: "Walker", g: "people" });
  return bp(p, prompted(prompt, "City Street"), `A row of shops, a ${main} on a marked road, a traffic light, street lamps and a little park with people.`);
}

function station(prompt: string, tier: Tier, kind: "fire" | "police"): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, P === 16 ? "light gray" : "dark gray");
  const fire = kind === "fire";
  const veh: Vehicle = fire ? "fire truck" : "police car";
  const crew = fire ? FIGS.firefighter : FIGS.police;
  if (P === 16) {
    p.ops.push({ op: "vehicle", kind: veh, x: 0, y: 1, facing: "+x", label: titleCase(veh), g: "vehicle" });
    p.ops.push({ op: "figure", x: 2, y: 10, facing: "+y", fig: crew, label: fire ? "Firefighter" : "Police officer", g: "crew" });
    p.ops.push({ op: "prop", t: fire ? "barrel" : "traffic light", x: 13, y: 12, color: fire ? "red" : undefined, g: "props" });
    return bp(p, prompted(prompt, fire ? "Fire Truck" : "Police Car"), `A ${veh} with its crew.`);
  }
  p.ops.push({ op: "building", x: 1, y: 1, w: 14, d: 9, floors: 2, wall: fire ? "dark red" : "white", trim: fire ? "white" : "dark blue", roof: "dark gray", roofStyle: "flat", door: "+y", window: fire ? "white" : "dark blue", label: fire ? "Fire station" : "Police station", g: "station" });
  p.ops.push({ op: "tower", cx: 19, cy: 4, r: 2, height: 10, wall: fire ? "dark red" : "white", roof: "dark gray", top: "battlements", flag: fire ? "red" : "dark blue", label: "Lookout tower", g: "tower" });
  p.ops.push({ op: "vehicle", kind: veh, x: 2, y: 13, facing: "+x", label: titleCase(veh), g: "vehicle1" });
  if (tier === "large") p.ops.push({ op: "vehicle", kind: fire ? "ambulance" : "police car", x: 2, y: 22, facing: "+x", label: fire ? "Ambulance" : "Patrol car", g: "vehicle2" });
  p.ops.push({ op: "road", x0: 0, y0: 30, x1: 31, y1: 30, g: "road" });
  const n = tier === "large" ? 3 : 2;
  p.ops.push({ op: "army", x: 22, y: 13, facing: "-x", count: n, perRow: 1, fig: crew, label: fire ? "Firefighters" : "Officers", g: "crew" });
  if (fire) p.ops.push({ op: "prop", t: "flame", x: 27, y: 22, g: "fire" }, { op: "prop", t: "campfire", x: 25, y: 24, g: "fire" });
  else p.ops.push({ op: "prop", t: "traffic light", x: 28, y: 24, g: "street" });
  p.ops.push({ op: "prop", t: "lamp", x: 30, y: 1, g: "street" });
  return bp(p, prompted(prompt, fire ? "Fire Station" : "Police Station"), `A ${kind} station with a lookout tower, a ${veh}${tier === "large" ? ", a second vehicle" : ""} and ${n} ${fire ? "firefighters" : "officers"}.`);
}

function airport(prompt: string, tier: Tier, kind: Aircraft): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, "dark gray");
  const cols = promptColors(prompt);
  if (P === 16) {
    p.ops.push({ op: "aircraft", kind: kind === "airliner" ? "plane" : kind, x: 0, y: 0, facing: "+x", body: cols[0], label: titleCase(kind), g: "plane" });
    return bp(p, prompted(prompt, titleCase(kind)), `A ${kind} on a stand.`);
  }
  const big = tier === "large" && kind !== "helicopter";
  p.ops.push({ op: "aircraft", kind: big ? "airliner" : kind, x: 1, y: 1, facing: "+x", body: cols[0], trim: cols[1], label: titleCase(big ? "airliner" : kind), g: "plane" });
  p.ops.push({ op: "tower", cx: 28, cy: 4, r: 2.5, height: 12, wall: "white", roof: "dark gray", top: "battlements", glass: "trans light blue", label: "Control tower", g: "tower" });
  p.ops.push({ op: "road", x0: 0, y0: 28, x1: 31, y1: 28, lines: "yellow", label: "Runway", g: "runway" });
  p.ops.push({ op: "figure", x: 27, y: 12, facing: "-x", fig: FIGS.pilot, label: "Pilot", g: "crew" });
  if (tier === "large") p.ops.push({ op: "vehicle", kind: "van", x: 24, y: 18, facing: "-y", label: "Service van", g: "van" });
  return bp(p, prompted(prompt, "Airport"), `A ${big ? "airliner" : kind} at the stand, a control tower, a runway and the pilot.`);
}

function space(prompt: string, tier: Tier): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, P === 16 ? "dark gray" : "dark gray");
  const cols = promptColors(prompt);
  if (P === 16) {
    p.ops.push({ op: "rocket", cx: 8, cy: 8, height: 10, body: cols[0], trim: cols[1], label: "Rocket", g: "rocket" });
    p.ops.push({ op: "figure", x: 13, y: 13, facing: "-x", fig: FIGS.astronaut, label: "Astronaut", g: "crew" });
    return bp(p, prompted(prompt, "Space Rocket"), "A rocket on its launch pad and an astronaut.");
  }
  p.ops.push({ op: "rocket", cx: 10, cy: 10, height: tier === "large" ? 20 : 14, body: cols[0], trim: cols[1], label: "Rocket", g: "rocket" });
  p.ops.push({ op: "tower", cx: 4, cy: 4, r: 1.5, height: tier === "large" ? 14 : 10, wall: "red", roof: "light gray", top: "battlements", label: "Launch tower", g: "tower" });
  p.ops.push({ op: "building", x: 20, y: 2, w: 10, d: 7, floors: 1, wall: "white", trim: "blue", roof: "light gray", roofStyle: "flat", door: "+y", window: "trans light blue", label: "Mission control", g: "base" });
  p.ops.push({ op: "army", x: 21, y: 13, facing: "-x", count: tier === "large" ? 3 : 2, perRow: 3, fig: FIGS.astronaut, label: "Astronauts", g: "crew" });
  if (tier === "large") p.ops.push({ op: "vehicle", kind: "jeep", x: 18, y: 22, facing: "+x", body: "white", trim: "dark gray", label: "Moon buggy", g: "buggy" });
  p.ops.push({ op: "prop", t: "antenna", x: 28, y: 12, g: "base" }, { op: "prop", t: "rock pile", x: 2, y: 26, g: "rocks" }, { op: "prop", t: "crystal cluster", x: 10, y: 26, color: "trans light blue", g: "rocks" });
  return bp(p, prompted(prompt, "Rocket Launch"), "A rocket on its pad beside a launch tower, mission control, astronauts and a moon buggy.");
}

function raceTrack(prompt: string, tier: Tier): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, "dark gray");
  const cols = promptColors(prompt);
  if (P === 16) {
    p.ops.push({ op: "vehicle", kind: "race car", x: 2, y: 2, facing: "+x", body: cols[0], label: "Race car", g: "car" });
    p.ops.push({ op: "road", x0: 0, y0: 11, x1: 15, y1: 11, label: "Start line", g: "track" });
    p.ops.push({ op: "figure", x: 13, y: 12, facing: "-x", fig: FIGS.driver, label: "Driver", g: "driver" });
    return bp(p, prompted(prompt, "Race Car"), "A race car on the start line with its driver.");
  }
  const cars: [number, number, string][] = [[2, 8, cols[0] ?? "red"], [16, 8, cols[1] ?? "blue"], [2, 16, cols[2] ?? "yellow"], [16, 16, "green"]];
  const n = tier === "large" ? 4 : 2;
  for (let i = 0; i < n; i++) p.ops.push({ op: "vehicle", kind: "race car", x: cars[i][0], y: cars[i][1], facing: "+x", body: cars[i][2], label: "Race car", g: `car${i}` });
  p.ops.push({ op: "road", x0: 0, y0: 14, x1: 31, y1: 14, g: "track" }, { op: "road", x0: 0, y0: 23, x1: 31, y1: 23, g: "track" });
  p.ops.push({ op: "building", x: 2, y: 1, w: 20, d: 5, floors: 1, wall: "white", trim: "red", roof: "red", roofStyle: "flat", door: "+y", window: "black", label: "Pit garage", g: "pits" });
  p.ops.push({ op: "prop", t: "flag", x: 30, y: 10, color: "black", g: "finish" }, { op: "prop", t: "flag", x: 30, y: 20, color: "white", g: "finish" });
  p.ops.push({ op: "army", x: 4, y: 27, facing: "-y", count: tier === "large" ? 4 : 2, perRow: 4, fig: FIGS.driver, label: "Drivers", g: "drivers" });
  return bp(p, prompted(prompt, "Race Track"), `${n} race cars on a marked track, a pit garage, flags and the drivers.`);
}

function zoo(prompt: string, tier: Tier): Blueprint {
  const P = plateFor(tier);
  const p = plan(P, "green");
  const named = ANIMAL_WORDS.filter(([, w]) => has(prompt, w)).map(([a]) => a);
  const pool: Animal[] = named.length ? named : ["elephant", "giraffe", "lion", "zebra"];
  if (P === 16) {
    p.ops.push({ op: "animal", species: pool[0], x: 1, y: 2, facing: "+x", label: titleCase(pool[0]), g: "animal" });
    p.ops.push({ op: "figure", x: 13, y: 13, facing: "-x", fig: FIGS.keeper, label: "Keeper", g: "keeper" });
    return bp(p, prompted(prompt, titleCase(pool[0])), `A ${pool[0]} and its keeper.`);
  }
  // pens above and below the path: the first animal in a row starts at the left edge, a second one
  // faces it from the right edge when there is room; animals that fit nowhere are left out
  const n = tier === "large" ? 4 : 2;
  const rows = [{ y: 1, end: -1 }, { y: 15, end: -1 }];
  const kept: Animal[] = [];
  for (let i = 0; i < n; i++) {
    const a = pool[i % pool.length];
    for (const row of rows) {
      const first = row.end < 0;
      if (!first && tier !== "large") continue;
      const facing = first ? "+x" : "-x";
      const box = animalBox(a, facing);
      if (box.y1 - box.y0 > 11) break;
      const x = first ? 1 - box.x0 : 30 - box.x1;
      if (!first && x + box.x0 <= row.end + 1) continue;
      p.ops.push({ op: "animal", species: a, x, y: row.y - box.y0, facing, label: titleCase(a), g: `pen${i}` });
      row.end = first ? x + box.x1 : 99;
      kept.push(a);
      break;
    }
  }
  p.ops.push({ op: "path", x0: 0, y0: 13, x1: 31, y1: 14, color: "tan", g: "path" });
  p.ops.push({ op: "figure", x: 15, y: 28, facing: "-y", fig: FIGS.keeper, label: "Keeper", g: "people" }, { op: "figure", x: 20, y: 28, facing: "-y", fig: FIGS.walker[0], label: "Visitor", g: "people" });
  p.ops.push({ op: "prop", t: "palm tree", x: 27, y: 27, g: "trees" }, { op: "prop", t: "round tree", x: 2, y: 28, g: "trees" });
  if (tier === "large") p.ops.push({ op: "vehicle", kind: "jeep", x: 4, y: 24, facing: "+x", label: "Safari jeep", g: "jeep" });
  return bp(p, prompted(prompt, "Zoo"), `A zoo with ${[...new Set(kept)].join(", ")}, a path, a keeper and visitors.`);
}

// ---- single subjects ----

function oneVehicle(prompt: string, tier: Tier, kind: Vehicle): Blueprint {
  const cols = promptColors(prompt);
  const P = plateFor(tier);
  if (tier === "small") {
    return { title: prompted(prompt, titleCase(kind)), summary: `A ${kind} with working wheels.`, baseplate: null, ops: [{ op: "vehicle", kind, x: 0, y: 0, facing: "+x", body: cols[0], trim: cols[1], label: titleCase(kind), g: "vehicle" }] };
  }
  if (["fire truck", "ambulance"].includes(kind) && tier === "large") return station(prompt, tier, "fire");
  if (kind === "police car" && tier === "large") return station(prompt, tier, "police");
  if (kind === "tractor") return farm(prompt, tier);
  if (kind === "race car") return raceTrack(prompt, tier);
  if (tier === "medium" && !["bus", "school bus", "fire truck", "garbage truck", "truck"].includes(kind)) return vehicleVignette(prompt, kind);
  return street(prompt, tier === "medium" && P === 32 ? "medium" : tier, kind);
}

/** One vehicle shown the way a small retail set shows it: on a corner of street with a pavement, a lamp and its driver. */
function vehicleVignette(prompt: string, kind: Vehicle): Blueprint {
  const cols = promptColors(prompt);
  const p = plan(16, "dark gray");
  p.ops.push({ op: "path", x0: 0, y0: 0, x1: 15, y1: 1, color: "light gray", g: "street" } as Op);
  p.ops.push({ op: "road", x0: 0, y0: 11, x1: 15, y1: 11, g: "road" } as Op);
  p.ops.push({ op: "vehicle", kind, x: 2, y: 4, facing: "+x", body: cols[0], trim: cols[1], driver: FIGS.driver, label: titleCase(kind), g: "vehicle" } as Op);
  p.ops.push({ op: "prop", t: "lamp", x: 14, y: 0, g: "street" } as Op, { op: "prop", t: "bush", x: 0, y: 0, color: "green", g: "street" } as Op);
  p.ops.push({ op: "figure", x: 12, y: 13, facing: "-y", fig: FIGS.walker[0], label: "Walker", g: "people" } as Op);
  return bp(p, prompted(prompt, titleCase(kind)), `A ${kind} with real wheels and a driver, parked on a street corner with a pavement, a lamp post and a passer-by.`);
}

function oneAnimal(prompt: string, tier: Tier, a: Animal): Blueprint {
  const cols = promptColors(prompt);
  if (tier === "small") return { title: prompted(prompt, titleCase(a)), summary: `A brick-built ${a}.`, baseplate: null, ops: [{ op: "animal", species: a, x: 0, y: 0, facing: "+x", color: cols[0], color2: cols[1], label: titleCase(a), g: "animal" }] };
  if (["cow", "pig", "sheep", "horse"].includes(a)) return farm(prompt, tier);
  if (tier === "medium") {
    // one big animal on a 32 plate
    const p = plan(32, "green");
    p.ops.push({ op: "animal", species: a, x: 1, y: 6, facing: "+x", color: cols[0], color2: cols[1], scale: 2, label: titleCase(a), g: "animal" });
    p.ops.push({ op: "prop", t: "round tree", x: 28, y: 1, g: "trees" }, { op: "prop", t: "flowers", x: 2, y: 28, g: "trees" });
    return bp(p, prompted(prompt, titleCase(a)), `A big brick-built ${a} on a grass plate.`);
  }
  return zoo(prompt, tier);
}

/**
 * Keep a composed scene inside the kit's piece budget: drop the last-added details (people, props,
 * second vehicles) one at a time until it fits. The first operation, the main build, always stays.
 */
function fitBudget(b: Blueprint | null, tier: Tier): Blueprint | null {
  if (!b) return b;
  const max = TIERS[tier].maxPieces;
  let cur = b;
  for (let i = 0; i < 12; i++) {
    // one tiling pass is enough to count pieces (the full build tries more layouts later)
    const m = buildModel(cur, tier, 1);
    if (m.pieceCount <= max - 10) return cur;
    // a lone stadium sheds players first; a scene drops its last-added piece
    const only = cur.ops.length === 1 ? cur.ops[0] : null;
    if (only && only.op === "stadium" && (only.players ?? 0) > 0) cur = { ...cur, ops: [{ ...only, players: (only.players ?? 1) - 1 }] };
    else if (cur.ops.length > 1) cur = { ...cur, ops: cur.ops.slice(0, -1) };
    else break;
  }
  return cur;
}

/** The composer's entry point: a blueprint for the prompt, or null when it knows nothing in it. */
export function composeBlueprint(prompt: string, tier: Tier): Blueprint | null {
  return fitBudget(composeRaw(prompt, tier), tier);
}

/** Whether the prompt names a whole place this planner lays out (a farm, a zoo, a street...). */
export function namesPlace(prompt: string): boolean {
  const p = prompt.toLowerCase();
  return PLACE_WORDS.some((w) => has(p, w));
}
const PLACE_WORDS = [
  ["stadium", "soccer", "football", "arena", "pitch", "world cup", "basketball court"], ["farm", "barn", "ranch", "farmyard"],
  ["fire station", "firehouse", "fire house", "fire brigade", "firefighter", "fireman"], ["police station", "police department", "police officer", "policeman"],
  ["airport", "runway", "hangar", "airfield"], ["space", "rocket", "launch", "astronaut", "moon", "mars", "nasa", "spaceship", "spacecraft"],
  ["race track", "racetrack", "race course", "grand prix", "racing", "circuit"], ["zoo", "safari", "jurassic", "wildlife park", "dinosaur park"],
  ["city", "street", "town", "downtown", "traffic", "crossroad", "high street", "main street"],
];

/** Where the first vehicle, aircraft or animal word is in the prompt (-1 when there is none). */
export function firstThingAt(prompt: string): number {
  const p = prompt.toLowerCase();
  let at = -1;
  for (const table of [VEHICLE_WORDS, AIRCRAFT_WORDS, ANIMAL_WORDS] as [unknown, string[]][][])
    for (const [, words] of table)
      for (const w of words) {
        const m = new RegExp(`\\b${w}(s|es)?(?![a-z])`, "i").exec(p);
        if (m && (at < 0 || m.index < at)) at = m.index;
      }
  return at;
}

function composeRaw(prompt: string, tier: Tier): Blueprint | null {
  const p = prompt.toLowerCase();
  if (has(p, ["stadium", "soccer", "football", "arena", "pitch", "world cup", "basketball court"])) return stadium(prompt, tier);
  if (has(p, ["farm", "barn", "ranch", "farmyard"])) return farm(prompt, tier);
  if (has(p, ["fire station", "firehouse", "fire house", "fire brigade", "firefighter", "fireman"])) return station(prompt, tier, "fire");
  if (has(p, ["police station", "police department", "police officer", "policeman"])) return station(prompt, tier, "police");
  if (has(p, ["airport", "runway", "hangar", "airfield"])) return airport(prompt, tier, firstOf(p, AIRCRAFT_WORDS) ?? "plane");
  if (has(p, ["space", "rocket", "launch", "astronaut", "moon", "mars", "nasa", "spaceship", "spacecraft"])) return space(prompt, tier);
  if (has(p, ["race track", "racetrack", "race course", "grand prix", "racing", "circuit"])) return raceTrack(prompt, tier);
  if (has(p, ["zoo", "safari", "jurassic", "wildlife park", "dinosaur park"])) return zoo(prompt, tier);
  if (has(p, ["city", "street", "town", "downtown", "traffic", "crossroad", "high street", "main street"])) return street(prompt, tier, firstOf(p, VEHICLE_WORDS) ?? undefined);
  const air = firstOf(p, AIRCRAFT_WORDS);
  if (air) return tier === "small" ? airport(prompt, tier, air) : airport(prompt, tier, air);
  const veh = firstOf(p, VEHICLE_WORDS);
  const animal = firstOf(p, ANIMAL_WORDS);
  // "a dog in a car": the first-named thing leads
  if (veh && (!animal || p.search(new RegExp(VEHICLE_WORDS.find(([k]) => k === veh)![1][0])) < p.search(new RegExp(ANIMAL_WORDS.find(([k]) => k === animal)![1][0])))) return oneVehicle(prompt, tier, veh);
  if (animal) return oneAnimal(prompt, tier, animal);
  return null;
}

/** When nothing at all matches: a small town scene rather than an abstract shape. */
export function fallbackBlueprint(prompt: string, tier: Tier): Blueprint {
  const b = fitBudget(street(prompt, tier), tier)!;
  return { ...b, title: prompted(prompt, "Brick Town"), summary: "The free designer does not know this subject yet, so it built a town scene. With the AI designer switched on it designs the exact subject." };
}
