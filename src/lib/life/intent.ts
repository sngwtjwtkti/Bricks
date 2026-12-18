/**
 * Understanding: what the customer wants the living kit to BE and to DO.
 *
 * Reads the words of the prompt and, when there is one, what was seen in their photo (labels from the
 * on-device image classifier, or Claude's caption when PHOTO_AI is on), and decides:
 *   - the subject and its body type (a vehicle drives, a creature looks around, a tower shines...)
 *   - the abilities: every move, light, sound and sense the kit should have
 *   - the game, if it is one (soccer, race, a target game), and how many players
 *
 * Abilities the customer named are "asked"; the rest are sensible defaults for that body type
 * ("assumed"), listed so the plan can say what it added on its own.
 * Pure and deterministic, safe in the browser and on the server.
 */

export type Body = "vehicle" | "creature" | "flyer" | "building" | "tower" | "boat" | "rocket" | "arena" | "scene" | "object";

export type AbilityId =
  | "drive" // wheels, steered by the phone joystick
  | "flap" // wings beat
  | "turnHead" // head looks around
  | "wave" // an arm waves
  | "glowEyes"
  | "fireBreath" // flickering fire light
  | "roar" // a big sound from the set
  | "smoke" // cool water mist from a chimney, nostrils or engine
  | "lights" // windows, headlights, lamps
  | "beacon" // a turning light on top
  | "spin" // something turns round and round (turntable)
  | "siren"
  | "door" // a door or gate swings open
  | "rock" // rocks on the waves
  | "launch" // a quick kick upwards or forwards (solenoid)
  | "cannon" // fires: flash, boom, recoil
  | "kick" // a player's kicking leg
  | "grab" // a magnet picks things up
  | "goal" // notices a ball or object passing (break-beam)
  | "scoreboard" // a little screen
  | "touch" // reacts when touched
  | "shake" // notices being knocked or picked up (tilt switch)
  | "night" // wakes up when the room goes dark (light sensor)
  | "rumble" // the ground shakes
  | "snow" // snow haze blown across
  | "flag" // a flag waves
  | "lift" // something rises and falls
  | "propeller" // a fan or rotor spins
  | "music"; // plays music and sound effects

export type GameKind = "soccer" | "race" | "target" | "battle" | "show";

export interface PhotoHints {
  /** What the image classifier saw, best first (score 0..1). */
  labels: { name: string; score: number }[];
  /** Main colours, as catalog colour names. */
  colors?: string[];
  /** One plain sentence about the photo (Claude path only). */
  caption?: string;
  source: "device" | "claude";
}

export interface KitIntent {
  subject: string; // plain words: "dragon", "race car", "golden retriever"
  body: Body;
  abilities: AbilityId[];
  asked: AbilityId[];
  assumed: AbilityId[];
  game: GameKind | null;
  players: 1 | 2;
  colors: string[];
  from: "words" | "photo" | "words+photo";
  /** What the engine assumed, in plain words, for the plan's notes. */
  assumptions: string[];
}

export const ABILITY_LABEL: Record<AbilityId, string> = {
  drive: "Drives where you steer it",
  flap: "Flaps its wings",
  turnHead: "Turns its head to look around",
  wave: "Waves an arm (or wags a tail)",
  glowEyes: "Glowing eyes",
  fireBreath: "Breathes fire (flickering light)",
  roar: "Roars and makes sounds from its own speaker",
  smoke: "Puffs smoke (cool water mist)",
  lights: "Lights up",
  beacon: "A turning beacon light",
  spin: "Spins round",
  siren: "Siren and flashing lights",
  door: "A door or gate that opens",
  rock: "Rocks on the waves",
  launch: "Launches with a quick kick",
  cannon: "Fires its cannon: flash, boom and recoil",
  kick: "Kicks the ball",
  grab: "Picks things up with a magnet",
  goal: "Notices when a ball or object passes",
  scoreboard: "A real screen for the score",
  touch: "Reacts when you touch it",
  shake: "Notices when it's knocked or picked up",
  night: "Wakes up when the room goes dark",
  rumble: "Makes the ground rumble",
  snow: "Snow haze blowing across",
  flag: "A waving flag",
  lift: "Lifts something up and down",
  propeller: "A spinning propeller or rotor",
  music: "Plays music",
};

/** Words that ask for an ability. */
const ASK: [AbilityId, RegExp][] = [
  ["drive", /\b(drive|drives|driving|drivable|steer|remote.?control|rc\b|race[sd]?\b|racing|moves? around|rolls? around|controller)/],
  ["flap", /\b(flap|flaps|flapping|flutter|wings? (move|beat))/],
  ["turnHead", /\b(turns? (its|his|her|the)? ?head|looks? around|head turns?|nod|nods)/],
  ["wave", /(?<!(the|on|of|ocean|sea|big|giant|crashing) )\b(wave|waves|waving)\b(?! on| of)|\b(wag|wags|wagging)\b/],
  ["glowEyes", /\b(glowing eyes|eyes (glow|light)|red eyes|laser eyes)/],
  ["fireBreath", /\b(fire.?breath|breath(e|es|ing)? fire|fire.?breathing|spits? fire|flames?)\b/],
  ["roar", /\b(roar|roars|roaring|growl|bark|barks|barking|meow|howl|sounds?|noise|speaks?|talks?)\b/],
  ["smoke", /\b(smoke|smoking|steam|fog|mist|smoky)\b/],
  ["lights", /\b(lights?|lit|glow|glows|glowing|lamps?|lanterns?|illuminat|spooky lights|neon|headlights?)\b/],
  ["beacon", /\b(beacon|rotating light|lighthouse lamp|searchlight)/],
  ["spin", /\b(spin|spins|spinning|rotat\w*|turns? round|carousel|merry.?go.?round|turntable)/],
  ["siren", /\b(siren|police|fire truck|fire engine|ambulance|emergency)/],
  ["door", /\b(door|doors|gate|gates|drawbridge|hatch|opens?)\b/],
  ["rock", /\b(rocks? on the waves|rocking|sways?|bobs?)\b/],
  ["launch", /\b(launch|launches|launching|lift.?off|blast.?off|catapult|jump|jumps|pops? up)\b/],
  ["cannon", /\b(cannons?|fires? (its|the) cannon|shoots?|shooting|blaster|lasers?)\b/],
  ["kick", /\b(kick|kicks|kicking|shoot the ball)\b/],
  ["grab", /\b(magnet|grab|grabs|picks? up|crane|claw|tow)\b/],
  ["goal", /\b(goals?|score|scores|scoring|finish line|lap|laps|counts?)\b/],
  ["scoreboard", /\b(scoreboard|screen|display|timer|countdown)\b/],
  ["touch", /\b(touch|touches|tap it|pet it|pat|doorbell|press)\b/],
  ["shake", /\b(shake|shakes|knock|knocked|pick it up|tilt)\b/],
  ["night", /\b(at night|in the dark|night mode|when it.s dark|nightlight|night light)\b/],
  ["rumble", /\b(rumble|rumbles|earthquake|shakes the ground|erupt|erupts|eruption|stomp)/],
  ["snow", /\b(snow|snowy|snowing|blizzard|winter)\b/],
  ["flag", /\b(flag|flags|banner)\b/],
  ["lift", /\b(lift|lifts|elevator|rises?|goes up and down|piston|drawbridge)\b/],
  ["propeller", /\b(propeller|rotor|fan|helicopter|windmill|wind turbine)\b/],
  ["music", /\b(music|song|sing|sings|plays? a tune|disco|dj|band)\b/],
];

/** Body types from the subject words, most specific first. */
const BODY: [Body, RegExp][] = [
  ["arena", /\b(stadium|soccer|football|pitch|arena|penalty|goal ?keeper|hockey|basketball|pinball)\b/],
  ["rocket", /\b(rocket|space shuttle|missile|launch pad|spaceship|space ship|starship)\b/],
  ["flyer", /\b(dragon|plane|aeroplane|airplane|jet|helicopter|airliner|bird|eagle|owl|phoenix|bat|butterfly|griffin|pegasus|drone)\b/],
  ["boat", /\b(ship|boat|galleon|pirate ship|yacht|canoe|submarine|ferry|tugboat|speedboat|schooner)\b/],
  ["vehicle", /\b(car|cars|truck|bus|tractor|van|jeep|tank|buggy|kart|go.?kart|bike|motorbike|motorcycle|train|locomotive|tram|digger|excavator|bulldozer|forklift|race car|racecar|monster truck|taxi|limo|ambulance|fire engine)\b/],
  ["creature", /\b(dog|puppy|cat|kitten|robot|dino|dinosaur|t.?rex|animal|horse|pony|unicorn|monster|creature|bear|lion|tiger|elephant|giraffe|monkey|shark|whale|turtle|frog|snake|penguin|pig|cow|sheep|rabbit|bunny|fox|wolf|troll|ogre|golem|alien|retriever|terrier|poodle|beagle|husky|spaniel|labrador|bulldog|dachshund|corgi|pug)\b/],
  ["tower", /\b(lighthouse|tower|windmill|wind turbine|ferris wheel|carousel|clock tower|minaret|spire)\b/],
  ["scene", /\b(village|town|city|street|scene|island|camp|farm|zoo|park|market|harbou?r|port|kingdom|world|base|station|cove|forest|land)\b/],
  ["building", /\b(house|home|castle|cottage|shop|store|school|church|temple|cabin|hut|mansion|palace|hotel|restaurant|cafe|bakery|garage|barn|igloo|treehouse|haunted|hospital|museum|library|fort|fortress)\b/],
];

/** Abilities that fit each body when the words don't say (the "assumed" set). */
const DEFAULTS: Record<Body, AbilityId[]> = {
  vehicle: ["drive", "lights"],
  creature: ["turnHead", "glowEyes", "roar", "touch"],
  flyer: ["flap", "glowEyes", "roar"],
  building: ["lights", "door", "touch"],
  tower: ["lights", "beacon"],
  boat: ["rock", "lights"],
  rocket: ["launch", "smoke", "lights", "rumble"],
  arena: ["kick", "goal", "scoreboard", "lights"],
  scene: ["lights", "music"],
  object: ["lights", "touch"],
};

/** Extra defaults for well-known subjects. */
const SUBJECT_DEFAULTS: [RegExp, AbilityId[]][] = [
  [/\bdragon/, ["fireBreath", "smoke", "rumble"]],
  [/\b(police|fire truck|fire engine|ambulance)/, ["siren"]],
  [/\b(robot)/, ["wave"]],
  [/\b(dog|puppy|retriever|terrier|poodle|beagle|husky|spaniel|labrador|bulldog|dachshund|corgi|pug)/, ["wave"]],
  [/\b(pirate|cannon|warship|battleship|tank)/, ["cannon"]],
  [/\b(haunted|ghost|spooky|halloween)/, ["smoke", "music"]],
  [/\b(christmas|xmas|santa|sleigh|snowman|winter)/, ["snow", "music"]],
  [/\b(lighthouse)/, ["beacon", "music"]],
  [/\b(volcano)/, ["rumble", "smoke"]],
  [/\b(helicopter|windmill|plane|airplane|aeroplane|jet)/, ["propeller"]],
  [/\b(castle|fort|fortress|kingdom)/, ["flag", "door"]],
  [/\b(crane|digger|excavator|tow)/, ["grab", "lift"]],
  [/\b(disco|dj|concert|band|stage)/, ["music", "spin"]],
  [/\b(carousel|merry.?go.?round|ferris wheel|turntable)/, ["spin", "music"]],
];

/**
 * Image-classifier labels (ImageNet-style names) to plain subject words. Anything not listed keeps
 * its own name ("a golden retriever" is already a good subject).
 */
const LABEL_WORDS: [RegExp, string][] = [
  [/retriever|terrier|poodle|beagle|shepherd|husky|spaniel|labrador|bulldog|dachshund|corgi|pug|collie|chihuahua|dalmatian|malamute|samoyed|pomeranian|schnauzer|setter|pointer|hound|mastiff|boxer|doberman|rottweiler|whippet|greyhound|maltese|shih.?tzu|papillon|\bdog\b|puppy/, "dog"],
  [/tabby|tiger cat|persian cat|siamese|egyptian cat|\bcat\b|kitten/, "cat"],
  [/sports car|race car|racer|convertible|beach wagon|cab\b|limousine|minivan|\bcar\b|model t|jeep|pickup/, "race car"],
  [/fire engine|fire truck/, "fire truck"],
  [/police van|police car/, "police car"],
  [/ambulance/, "ambulance"],
  [/tractor|harvester|thresher/, "tractor"],
  [/trailer truck|tow truck|garbage truck|moving van|\btruck\b/, "truck"],
  [/steam locomotive|electric locomotive|passenger car|freight car|bullet train|streetcar|\btrain\b/, "train"],
  [/go.?kart|golf cart/, "go-kart"],
  [/airliner|warplane|airship|\bplane\b|aircraft/, "plane"],
  [/space shuttle|missile|projectile|rocket/, "rocket"],
  [/schooner|pirate|galleon|catamaran|trimaran|yawl|container ship|liner|fireboat|speedboat|lifeboat|canoe|gondola|submarine|\bship\b|\bboat\b/, "ship"],
  [/castle|palace|monastery|church|mosque|stupa|dome|bell cote|boathouse|barn|greenhouse|cinema|library|restaurant|bakery|toyshop|bookshop|shop|home|house/, "house"],
  [/beacon|lighthouse/, "lighthouse"],
  [/windmill|wind turbine/, "windmill"],
  [/carousel|merry.?go.?round/, "carousel"],
  [/robot|android/, "robot"],
  [/dinosaur|triceratops|t.?rex|stegosaurus/, "dinosaur"],
  [/\bdragon|komodo/, "dragon"],
  [/horse|sorrel|zebra|pony/, "horse"],
  [/bear|panda/, "bear"],
  [/lion|tiger|leopard|cheetah|jaguar|cougar/, "lion"],
  [/elephant|tusker/, "elephant"],
  [/owl|eagle|kite|vulture|hen|cock|macaw|parrot|bird|jay|robin|magpie|ostrich|flamingo|pelican|toucan|hummingbird/, "bird"],
  [/shark|whale|dolphin|orca|fish|goldfish|tench/, "shark"],
  [/frog|toad/, "frog"],
  [/turtle|tortoise|terrapin/, "turtle"],
  [/penguin/, "penguin"],
  [/soccer ball|football|stadium|scoreboard/, "soccer stadium"],
  [/volcano/, "volcano"],
  [/christmas|xmas|santa/, "christmas village"],
];

const COLOR_WORDS = /\b(red|blue|green|yellow|orange|black|white|gr[ae]y|pink|purple|brown|tan|gold|silver|lime|dark \w+|light \w+)\b/g;

export function photoSubject(hints: PhotoHints): string | null {
  const top = hints.labels.filter((l) => l.score >= 0.08).slice(0, 5);
  for (const l of top) {
    const n = l.name.toLowerCase();
    for (const [re, w] of LABEL_WORDS) {
      if (!re.test(n)) continue;
      const name = cleanLabel(n);
      // keep the breed: "golden retriever" -> "golden retriever dog"
      if (w === "dog" || w === "cat") return new RegExp(`\\b${w}\\b`).test(name) ? name : `${name} ${w}`;
      return w;
    }
  }
  return top[0] ? cleanLabel(top[0].name) : null;
}

function cleanLabel(s: string) {
  return s.toLowerCase().split(",")[0].replace(/_/g, " ").replace(/[^a-z \-']/g, "").trim();
}

/**
 * The words the design engine gets for a photo: the subject and its colours, merged with whatever the
 * customer typed. "make it breathe fire" + a dog photo -> "a tan and white golden retriever dog: make it breathe fire".
 */
export function photoPrompt(typed: string, hints: PhotoHints): string {
  const subject = hints.caption?.trim() || photoSubject(hints);
  const t = typed.trim();
  if (!subject) return t;
  const cols = (hints.colors ?? []).slice(0, 3);
  const thing = hints.caption ? subject.replace(/[.\s]+$/, "") : `${cols.length ? `a ${cols.join(" and ")} ` : "a "}${subject}`;
  if (!t) return thing;
  // the typed words already name the subject: keep them first, add the photo as a hint
  return `${t} (from my photo: ${thing})`;
}

/** Read a prompt (and optional photo hints) into what the kit is and does. */
export function readIntent(prompt: string, photo?: PhotoHints | null, model?: { zones?: { g: string; label: string }[] }): KitIntent {
  const typed = prompt.toLowerCase();
  const fromPhoto = photo ? (photo.caption ?? photoSubject(photo) ?? "").toLowerCase() : "";
  const all = `${typed} ${fromPhoto}`;
  const assumptions: string[] = [];

  // body: the earliest body word in the prompt wins (the subject usually comes first), photo next
  let body: Body = "object";
  let at = Infinity;
  for (const [b, re] of BODY) {
    const m = re.exec(typed);
    if (m && m.index < at) {
      at = m.index;
      body = b;
    }
  }
  if (at === Infinity && fromPhoto) for (const [b, re] of BODY) if (re.test(fromPhoto)) { body = b; break; }
  // a scene of several sub-assemblies beats a single building or object
  const zoneCount = model?.zones?.filter((z) => !/details|path|rocks|trees|road|track|pitch|markings|roof/i.test(`${z.g} ${z.label}`)).length ?? 0;
  if ((body === "building" || body === "object") && zoneCount >= 3) body = "scene";

  const subjectMatch = (BODY.find(([b]) => b === body)?.[1].exec(all)?.[0] ?? "").trim();
  const subject = (fromPhoto || subjectMatch || typed.split(/[,.!?]/)[0].replace(/^(a|an|the|my)\s+/, "").slice(0, 40)).trim() || "set";

  // abilities: asked in words, then the body's defaults, then the subject's extras
  const asked: AbilityId[] = [];
  for (const [id, re] of ASK) if (re.test(typed) && !asked.includes(id)) asked.push(id);
  // words that name a thing, not an ability
  if (body === "tower" && /lighthouse/.test(all) && asked.includes("lights") && !asked.includes("beacon")) asked.push("beacon");
  if (asked.includes("lift") && /drawbridge/.test(typed) && !asked.includes("door")) asked.push("door");
  if (body === "arena" && asked.includes("kick") === false && /soccer|football|penalty/.test(all)) asked.push("kick");

  const assumed: AbilityId[] = [];
  const push = (id: AbilityId) => !asked.includes(id) && !assumed.includes(id) && assumed.push(id);
  for (const id of DEFAULTS[body]) push(id);
  for (const [re, ids] of SUBJECT_DEFAULTS) if (re.test(all)) ids.forEach(push);
  // a living set always makes sound from its own speaker when it has something to say
  if ([...asked, ...assumed].some((a) => ["roar", "siren", "cannon", "launch", "goal", "music"].includes(a)) === false) push("music");

  // things that don't go together
  const abilities = [...asked, ...assumed].filter((a, i, xs) => xs.indexOf(a) === i);
  const drop = (id: AbilityId, why: string) => {
    const i = abilities.indexOf(id);
    if (i >= 0) {
      abilities.splice(i, 1);
      if (asked.includes(id)) assumptions.push(why);
    }
  };
  if (body === "building" || body === "tower") drop("drive", "Buildings stay put, so it doesn't drive; everything else on it moves.");
  if (body === "arena") drop("drive", "");
  if (body === "flyer" && !/plane|jet|helicopter|drone|airliner/.test(all)) drop("propeller", "");

  // game
  let game: GameKind | null = null;
  if (body === "arena" || /\b(soccer|football|penalty|goal)\b/.test(all)) game = "soccer";
  else if (/\b(race|racing|laps?|race track|grand prix|vs|versus)\b/.test(all) && (body === "vehicle" || /track/.test(all))) game = "race";
  else if (/\b(target|shooting gallery|knock (them|it) down|hit the)\b/.test(all)) game = "target";
  else if (/\b(battle|fight|war|attack|duel|versus)\b/.test(all)) game = "battle";
  const players: 1 | 2 = game === "soccer" || /\b(two players|2 players|two player|2.?player|vs|versus|against (a|my) friend|with a friend|multiplayer)\b/.test(all) ? 2 : 1;
  if (game === "race" && !abilities.includes("goal")) abilities.push("goal");
  if (game === "race" && !abilities.includes("drive")) abilities.unshift("drive");

  const colors = [...new Set([...(typed.match(COLOR_WORDS) ?? []), ...(photo?.colors ?? [])].map((c) => c.replace("grey", "gray")))].slice(0, 4);
  const from: KitIntent["from"] = photo && typed.trim() ? "words+photo" : photo ? "photo" : "words";
  if (photo && !typed.trim()) assumptions.push(`Read from your photo: ${subject}${colors.length ? `, ${colors.join(" and ")}` : ""}. Add a few words to change what it does.`);
  if (assumed.length) assumptions.push(`Added because a ${subject} usually does them: ${assumed.filter((a) => abilities.includes(a)).map((a) => ABILITY_LABEL[a].toLowerCase()).join("; ")}.`);
  return { subject, body, abilities, asked: asked.filter((a) => abilities.includes(a)), assumed: assumed.filter((a) => abilities.includes(a)), game, players, colors, from, assumptions: assumptions.filter(Boolean) };
}
