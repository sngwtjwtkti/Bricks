/**
 * Bring to life: turn any built design into a living set.
 *
 * Reads the model's sub-assemblies (zones) and placed parts (extras), decides what can move, light
 * up or sense, and plans the real electronics for each part: which board, which motors, lights and
 * sensors, which pins, what it costs. It also writes the game the Heart runs: the phone controls,
 * the parts that move on their own, and the rules ("when the beam breaks, flash the lights").
 *
 * The output runs on the WAKU Engine v0 firmware in /firmware (see `firmwareHeader`).
 * Pure and deterministic: the same model and prompt always give the same plan.
 */
import type { Model } from "../engine/build";
import type { Extra } from "../engine/extras";
import { ELEC, SOUND_TRACKS, type ElecId, type PortKind, type SoundName } from "./catalog";

export type { PortKind };

export interface LifePort {
  name: string; // max 9 characters, unique on its node
  kind: PortKind;
  pin: string; // XIAO pin label, D0..D10
  count?: number; // LEDs on a strip
  invert?: boolean;
  part: ElecId;
  does: string; // plain words: what it does in the set
}

export interface LifeNode {
  id: string; // radio name, max 11 characters
  label: string;
  kind: "heart" | "roller" | "spark";
  zone: string | null;
  at: { x: number; y: number }; // studs, where it hides in the model
  ports: LifePort[];
  hides: string; // where the board and power bank go
}

export interface GameControl { type: "joystick" | "button"; id?: string; label?: string; big?: boolean; toggle?: boolean; player?: number }
export type GameAction = (string | number | GameAction[])[];
export interface GameRule { on: string; do: GameAction[] }
export interface WakuGame {
  name: string;
  controls: GameControl[];
  drive: { player: number; node: string; left: string; right: string; speed: number }[];
  loops: { node: string; port: string; min: number; max: number; period: number }[];
  rules: GameRule[];
}

export interface BomLine { id: ElecId; name: string; qty: number; each: number; total: number; why: string }

export interface LifePlan {
  version: 1;
  title: string;
  mode: "game" | "show";
  theme: "soccer" | "christmas" | "fantasy" | "town" | "general";
  summary: string;
  nodes: LifeNode[];
  game: WakuGame;
  bom: BomLine[];
  electronicsUsd: number;
  notes: string[];
}

const PINS = ["D0", "D1", "D2", "D3", "D4", "D5", "D8", "D9", "D10"]; // D6/D7 left free for the serial port
const MAX_LEDS_PER_STRIP = 30;

const count = (xs: Extra[], ...kinds: string[]) => xs.filter((e) => kinds.includes(e.t)).length;
const clampName = (s: string, n: number) => s.replace(/[^a-zA-Z0-9]/g, "").slice(0, n) || "part";

/** What a sub-assembly is, from its name, its label and the parts in it. */
function classify(g: string, label: string, xs: Extra[]): "house" | "tower" | "dragon" | "ship" | "gate" | "squad" | "other" {
  const t = `${g} ${label}`.toLowerCase();
  if (/dragon/.test(t) || xs.some((e) => e.t === "dragon")) return "dragon";
  if (/ship|boat|galleon/.test(t)) return "ship";
  if (/tower|turret|lighthouse/.test(t)) return "tower";
  if (/gate/.test(t)) return "gate";
  if (/house|hall|home|shop|cottage|inn|church|building|cabin|castle keep|school/.test(t) || xs.some((e) => e.t === "door" || e.t === "window" || e.t === "window tall")) return "house";
  if (xs.some((e) => e.t === "minifig")) return "squad";
  return "other";
}

function themeOf(prompt: string, extras: Extra[]): LifePlan["theme"] {
  const p = prompt.toLowerCase();
  if (/soccer|football|goal|stadium|pitch|penalty|striker/.test(p)) return "soccer";
  if (/santa|christmas|xmas|sleigh|reindeer|snow|elf|gift/.test(p)) return "christmas";
  if (/dragon|wizard|castle|knight|spell|magic|witch/.test(p) || extras.some((e) => e.t === "dragon" || e.t === "spell orb" || e.t === "spell bolt")) return "fantasy";
  if (/town|village|city|street|house|shop/.test(p)) return "town";
  return "general";
}

class NodeBuilder {
  ports: LifePort[] = [];
  private used = new Set<string>();
  constructor(public id: string, public label: string, public kind: LifeNode["kind"], public zone: string | null, public at: { x: number; y: number }, public hides: string) {}
  add(name: string, kind: PortKind, part: ElecId, does: string, extra: Partial<LifePort> = {}) {
    let pin: string | undefined;
    if (kind === "display") {
      // the screen talks I2C on the board's fixed data pins: D4 (SDA) and D5 (SCL)
      if (this.used.has("D4") || this.used.has("D5")) return null;
      pin = "D4";
      this.used.add("D5");
    } else pin = PINS.find((x) => !this.used.has(x));
    if (!pin) return null;
    this.used.add(pin);
    const p: LifePort = { name: clampName(name, 9), kind, pin, part, does, ...(kind === "display" ? { count: 0x3c } : {}), ...extra };
    this.ports.push(p);
    return p;
  }
  get full() {
    return this.used.size >= PINS.length;
  }
  get node(): LifeNode {
    return { id: this.id, label: this.label, kind: this.kind, zone: this.zone, at: this.at, ports: this.ports, hides: this.hides };
  }
}

/** Plan the electronics and the game for a built model. */
export function planLife(model: Model, prompt: string): LifePlan {
  const extras = model.extras ?? [];
  const zones = model.zones ?? [];
  const theme = themeOf(prompt, extras);
  const notes: string[] = [];
  const nodes: NodeBuilder[] = [];
  const game: WakuGame = { name: model.title || "My set", controls: [], drive: [], loops: [], rules: [] };
  const wake: GameAction[] = [["sound", "wake"], ["say", `${model.title || "The set"} is awake.`]];
  const show: GameAction[] = [];
  const buttons: { id: string; label: string; big?: boolean; toggle?: boolean; actions: GameAction[] }[] = [];
  const center = (z: { x0: number; y0: number; x1: number; y1: number }) => ({ x: Math.round((z.x0 + z.x1) / 2), y: Math.round((z.y0 + z.y1) / 2) });
  const byGroup = (g: string) => extras.filter((e) => e.g === g);
  const ids = new Map<string, number>();
  const newId = (base: string) => {
    const n = (ids.get(base) ?? 0) + 1;
    ids.set(base, n);
    return clampName(`${base}${n}`, 11);
  };

  // ---- the Heart: always one, hidden in the largest building or under the baseplate
  const heartHome = zones.find((z) => classify(z.g, z.label, byGroup(z.g)) === "house") ?? zones[0];
  const heart = new NodeBuilder("heart", "Heart", "heart", heartHome?.g ?? null, heartHome ? center(heartHome) : { x: 0, y: 0 }, heartHome ? `Inside ${heartHome.label}, plugged into a USB charger` : "Under the baseplate, plugged into a USB charger");
  heart.add("speaker", "sound", "speaker", "Speaker: every sound comes from the set itself");
  nodes.push(heart);

  // ---- soccer: two players on Rollers and a stadium with goals, whatever the model has
  if (theme === "soccer") {
    const w = model.dims.x, d = model.dims.y;
    for (const [i, side] of [[1, "orange"], [2, "cyan"]] as const) {
      const id = i === 1 ? "striker" : "rival";
      const nb = new NodeBuilder(id, i === 1 ? "Striker (orange)" : "Rival (cyan)", "roller", null, { x: Math.round(w * (i === 1 ? 0.3 : 0.7)), y: Math.round(d / 2) }, "Inside the player's body, on its Roller base");
      nb.add("wheelL", "motor", "servo_cont", "Left wheel");
      nb.add("wheelR", "motor", "servo_cont", "Right wheel", { invert: true });
      nb.add("leg", "servo", "servo_pos", "Kicking leg at the hip");
      nb.add("magnet", "switch", "magnet", "Dribble magnet in the boot");
      nb.add("eyes", "leds", "led_strip", "Glowing eyes", { count: 2 });
      nodes.push(nb);
      wake.push(["fx", `${id}.eyes`, "solid", side === "orange" ? "#FF5B22" : "#2EE6FF", 0]);
    }
    const st = new NodeBuilder("stadium", "Stadium", "spark", null, { x: Math.round(w / 2), y: 0 }, "Inside the stand");
    st.add("lights", "leds", "led_strip", "Floodlights along the stand", { count: 30 });
    st.add("goalL", "beam", "beam", "Goal sensor, left goal");
    st.add("goalR", "beam", "beam", "Goal sensor, right goal");
    st.add("keeperL", "servo", "servo_pos", "Left goalkeeper");
    st.add("keeperR", "servo", "servo_pos", "Right goalkeeper");
    st.add("score", "display", "oled", "Scoreboard screen");
    nodes.push(st);
    game.controls.push({ type: "joystick", player: 0 }, { type: "button", id: "kick", label: "Kick", big: true }, { type: "button", id: "magnet", label: "Magnet", toggle: true });
    game.drive.push({ player: 0, node: "striker", left: "wheelL", right: "wheelR", speed: 90 });
    game.loops.push({ node: "stadium", port: "keeperL", min: 55, max: 125, period: 3200 }, { node: "stadium", port: "keeperR", min: 55, max: 125, period: 2700 });
    wake.push(["fx", "stadium.lights", "sweep", "#2EE6FF", 1200], ["after", 1300, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]);
    game.rules.push(
      { on: "btn:kick", do: [["set", "striker.magnet", 0], ["pulse", "striker.leg", 165, 220, 25], ["sound", "kick"]] },
      { on: "btn:magnet", do: [["toggle", "striker.magnet", 1]] },
      ...(["R", "L"] as const).map((s) => ({
        on: `beam:stadium.goal${s}`,
        do: [["score", s === "R" ? "orange" : "cyan", 1], ["fx", "stadium.lights", "flash", s === "R" ? "#FF5B22" : "#2EE6FF", 1800], ["sound", "goal"], ["say", `GOAL for ${s === "R" ? "orange" : "cyan"}!`], ["after", 1900, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]] as GameAction[],
      })),
    );
    if (!extras.some((e) => e.t === "minifig")) notes.push("This design has no players yet. The plan adds two Roller players and a stadium; ask for a soccer scene to get brick-built ones.");
  }

  // ---- every sub-assembly of the scene
  let fxNode: NodeBuilder | null = null;
  const fxSpark = () => {
    if (!fxNode) {
      fxNode = new NodeBuilder(newId("fx"), "Effects", "spark", null, { x: Math.round(model.dims.x / 2), y: Math.round(model.dims.y / 2) }, "Under the baseplate, in a hollow hill or wall");
      nodes.push(fxNode);
    }
    return fxNode;
  };

  let squads = 0;
  for (const z of zones) {
    const xs = byGroup(z.g);
    const kind = classify(z.g, z.label, xs);
    const at = center(z);
    if (kind === "house") {
      const id = newId("house");
      const nb = new NodeBuilder(id, z.label, "spark", z.g, at, `Inside ${z.label}, on the ground floor`);
      const win = count(xs, "window", "window tall");
      const lamps = count(xs, "lamp", "torch stand");
      nb.add("windows", "leds", "led_strip", `Lights behind ${win || "the"} window${win === 1 ? "" : "s"}`, { count: Math.min(MAX_LEDS_PER_STRIP, Math.max(2, win * 2 + lamps)) });
      if (count(xs, "door")) {
        nb.add("door", "servo", "servo_pos", "Front door that swings open");
        buttons.push({ id: `${id}door`, label: `Open ${z.label}`, actions: [["pulse", `${id}.door`, 100, 2500, 0], ["sound", "drop"]] });
      }
      if (nb.add("bell", "touch", "touch", "Doorbell: touch the door knocker")) {
        game.rules.push({ on: `touch:${id}.bell`, do: [["fx", `${id}.windows`, "flash", "#FFF6EC", 800], ["sound", "bells"], ["say", `Someone rang at ${z.label}.`]] });
      }
      if (theme === "christmas") {
        nb.add("chimney", "beam", "beam", "Chimney sensor: notices a gift landing");
        game.rules.push({ on: `beam:${id}.chimney`, do: [["fx", `${id}.windows`, "solid", "#FFB347", 0], ["sound", "bells"], ["say", `A gift landed in ${z.label}!`]] });
        wake.push(["fx", `${id}.windows`, "solid", "#1A0C06", 0]);
      } else {
        wake.push(["fx", `${id}.windows`, "breathe", "#FFB347", 0]);
      }
      show.push(["fx", `${id}.windows`, "flash", "#FFC933", 900]);
      nodes.push(nb);
    } else if (kind === "tower") {
      const id = newId("tower");
      const nb = new NodeBuilder(id, z.label, "spark", z.g, at, `Inside the base of ${z.label}`);
      nb.add("beacon", "leds", "led_strip", "Beacon and window lights", { count: Math.min(MAX_LEDS_PER_STRIP, 4 + count(xs, "window", "window tall") * 2) });
      nb.add("flag", "servo", "servo_pos", "Flag that waves on top");
      game.loops.push({ node: id, port: "flag", min: 60, max: 120, period: 1400 });
      wake.push(["fx", `${id}.beacon`, "breathe", "#FFC933", 0]);
      show.push(["fx", `${id}.beacon`, "flash", "#FF5B22", 900]);
      nodes.push(nb);
    } else if (kind === "dragon") {
      const id = newId("dragon");
      const nb = new NodeBuilder(id, z.label, "spark", z.g, at, "Inside the dragon's body, power bank under the hill it stands on");
      nb.add("wingL", "servo", "servo_pos", "Left wing");
      nb.add("wingR", "servo", "servo_pos", "Right wing", { invert: true });
      nb.add("eyes", "leds", "led_strip", "Glowing eyes", { count: 2 });
      const fire = count(xs, "fire breath", "flame") > 0 || extras.some((e) => e.t === "fire breath" && e.g === z.g);
      if (fire) nb.add("fire", "leds", "led_strip", "Fire breath that flickers", { count: 6 });
      const smoke = nb.add("smoke", "switch", "mist", "Smoke from the nostrils (cool water mist)");
      const shake = nb.add("rumble", "switch", "rumble", "Ground rumble when it roars");
      game.loops.push({ node: id, port: "wingL", min: 70, max: 110, period: 1800 }, { node: id, port: "wingR", min: 70, max: 110, period: 1800 });
      wake.push(["fx", `${id}.eyes`, "solid", "#FFC933", 0]);
      const roar: GameAction[] = [["fx", `${id}.eyes`, "flash", "#FF2010", 1500], ["pulse", `${id}.wingL`, 160, 600, 90], ["pulse", `${id}.wingR`, 160, 600, 90], ["sound", "roar"], ["say", "ROAR!"]];
      if (smoke) roar.push(["pulse", `${id}.smoke`, 1, 2500, 0]);
      if (shake) roar.push(["pulse", `${id}.rumble`, 1, 900, 0]);
      if (fire) roar.push(["fx", `${id}.fire`, "flash", "#FF5B22", 1500]);
      roar.push(["after", 1600, [["fx", `${id}.eyes`, "solid", "#FFC933", 0]]]);
      buttons.push({ id: `${id}roar`, label: "Dragon roar", big: true, actions: roar });
      show.push(...roar.filter((a) => a[0] === "fx"));
      nodes.push(nb);
    } else if (kind === "ship") {
      const id = newId("ship");
      const nb = new NodeBuilder(id, z.label, "spark", z.g, at, "Below deck");
      nb.add("rock", "servo", "servo_pos", "Rocks the ship on the waves (the hull sits on a pivot)");
      nb.add("lantern", "leds", "led_strip", "Deck lanterns", { count: 4 });
      game.loops.push({ node: id, port: "rock", min: 80, max: 100, period: 2600 });
      wake.push(["fx", `${id}.lantern`, "breathe", "#FFB347", 0]);
      buttons.push({ id: `${id}storm`, label: "Storm!", actions: [["fx", `${id}.lantern`, "flash", "#2EE6FF", 1200], ["pulse", `${id}.rock`, 130, 500, 90], ["sound", "storm"]] });
      nodes.push(nb);
    } else if (kind === "gate") {
      const id = newId("gate");
      const nb = new NodeBuilder(id, z.label, "spark", z.g, at, `Inside ${z.label}, beside the opening`);
      nb.add("gate", "servo", "servo_pos", "Gate that swings open and shut");
      buttons.push({ id: `${id}open`, label: `Open ${z.label}`, actions: [["pulse", `${id}.gate`, 100, 3000, 0], ["sound", "drop"]] });
      nodes.push(nb);
    } else if (kind === "squad" && theme !== "soccer") {
      const figs = count(xs, "minifig");
      if (!figs || squads >= 3) continue;
      squads++;
      const id = newId("squad");
      const nb = new NodeBuilder(id, z.label, "spark", z.g, at, "Under the squad's turntable base");
      nb.add("turn", "motor", "servo_cont", `Turntable under ${figs} figure${figs === 1 ? "" : "s"}: they turn to face you`);
      nb.add("spot", "leds", "led_strip", "Spotlight on the squad", { count: 4 });
      game.loops.push({ node: id, port: "turn", min: -25, max: 25, period: 4000 });
      wake.push(["fx", `${id}.spot`, "solid", "#FFF6EC", 0]);
      notes.push(`${z.label}: minifigures are too small for motors, so the squad stands on a turntable that turns them together.`);
      nodes.push(nb);
    }
  }

  // ---- a single model with no scene (a vehicle, a creature, an object)
  if (!zones.length && theme !== "soccer") {
    const p = prompt.toLowerCase();
    const at = { x: Math.round(model.dims.x / 2), y: Math.round(model.dims.y / 2) };
    if (/truck|car|bus|train|tractor|van|jeep|tank|buggy|vehicle|race|kart|bike/.test(p)) {
      const nb = new NodeBuilder("vehicle", model.title || "Vehicle", "roller", null, at, "In the chassis: the drive motors replace the axles");
      nb.add("wheelL", "motor", "servo_cont", "Left wheels");
      nb.add("wheelR", "motor", "servo_cont", "Right wheels", { invert: true });
      nb.add("lights", "leds", "led_strip", "Headlights, tail lights and a flashing beacon", { count: 6 });
      nodes.push(nb);
      game.controls.push({ type: "joystick", player: 0 });
      game.drive.push({ player: 0, node: "vehicle", left: "wheelL", right: "wheelR", speed: 85 });
      wake.push(["fx", "vehicle.lights", "solid", "#FFF6EC", 0]);
      buttons.push({ id: "siren", label: "Siren", big: true, actions: [["fx", "vehicle.lights", "flash", "#FF2010", 2500], ["sound", "siren"], ["after", 2600, [["fx", "vehicle.lights", "solid", "#FFF6EC", 0]]]] });
    } else if (/dog|cat|robot|dino|animal|horse|bird|owl|monster|creature|unicorn|bear/.test(p)) {
      const nb = new NodeBuilder("creature", model.title || "Creature", "spark", null, at, "Inside the body");
      nb.add("head", "servo", "servo_pos", "Head that turns to look around");
      nb.add("eyes", "leds", "led_strip", "Glowing eyes", { count: 2 });
      nodes.push(nb);
      game.loops.push({ node: "creature", port: "head", min: 60, max: 120, period: 3000 });
      wake.push(["fx", "creature.eyes", "solid", "#2EE6FF", 0]);
      buttons.push({ id: "hello", label: "Say hello", big: true, actions: [["fx", "creature.eyes", "flash", "#FFC933", 1200], ["pulse", "creature.head", 150, 500, 90], ["sound", "bells"]] });
    } else if (/rocket|plane|jet|ship|spaceship|helicopter|submarine|boat|ufo/.test(p)) {
      const nb = new NodeBuilder("craft", model.title || "Craft", "spark", null, at, "Inside the body");
      nb.add("engines", "leds", "led_strip", "Engine glow", { count: 6 });
      nodes.push(nb);
      wake.push(["fx", "craft.engines", "breathe", "#FF5B22", 0]);
      buttons.push({ id: "launch", label: "Launch!", big: true, actions: [["fx", "craft.engines", "flash", "#FFC933", 2000], ["sound", "launch"], ["after", 2100, [["fx", "craft.engines", "breathe", "#FF5B22", 0]]]] });
    }
  }

  // ---- small glowing details anywhere: lamps, torches, fires, crystals, spells, cauldrons, Christmas trees
  const lit = new Set(zones.filter((z) => ["house", "tower", "dragon"].includes(classify(z.g, z.label, byGroup(z.g)))).map((z) => z.g));
  const glow = extras.filter((e) => ["lamp", "torch stand", "campfire", "flame", "crystal", "crystal cluster", "spell orb", "spell bolt", "cauldron"].includes(e.t) && !(e.g && lit.has(e.g)));
  if (glow.length) {
    const nb = fxSpark();
    nb.add("glow", "leds", "led_strip", `${glow.length} glowing detail${glow.length === 1 ? "" : "s"}: lamps, fires, crystals, spells`, { count: Math.min(MAX_LEDS_PER_STRIP, glow.length) });
    wake.push(["fx", `${nb.id}.glow`, "breathe", theme === "fantasy" ? "#B05CFF" : "#FFB347", 0]);
    if (theme === "fantasy") buttons.push({ id: "spell", label: "Cast a spell", actions: [["fx", `${nb.id}.glow`, "flash", "#2EE6FF", 1400], ["sound", "spell"], ["after", 1500, [["fx", `${nb.id}.glow`, "breathe", "#B05CFF", 0]]]] });
  }
  const trees = extras.filter((e) => e.t === "pine tree");
  if (theme === "christmas" && trees.length) {
    const nb = fxSpark();
    nb.add("trees", "leds", "led_strip", "Christmas tree lights", { count: Math.min(MAX_LEDS_PER_STRIP, trees.length * 8) });
    wake.push(["fx", `${nb.id}.trees`, "rainbow", "#000000", 0]);
    if (nb.add("snow", "switch", "mist", "Snow haze from under the trees (cool water mist)")) {
      nb.add("wind", "light", "fan", "Fan that blows the haze across the village");
      buttons.push({ id: "snow", label: "Snow", toggle: true, actions: [["toggle", `${nb.id}.snow`, 1], ["toggle", `${nb.id}.wind`, 60]] });
    }
  }

  // ---- a show button that plays every part at once
  if (show.length) buttons.push({ id: "show", label: "Play the show", big: buttons.length === 0, actions: [...show, ["sound", "bells"]] });
  for (const b of buttons) {
    game.controls.push({ type: "button", id: b.id, label: b.label, big: b.big, toggle: b.toggle });
    game.rules.push({ on: `btn:${b.id}`, do: b.actions });
  }
  game.rules.unshift({ on: "wake", do: wake });
  // every sound plays on the phone and from the Heart's own speaker
  const withSpeaker = (list: GameAction[]): GameAction[] =>
    list.flatMap((a) => {
      if (a[0] === "after" && Array.isArray(a[2])) return [["after", a[1], withSpeaker(a[2] as GameAction[])]];
      if (a[0] === "sound") return [a, ["play", "heart.speaker", SOUND_TRACKS[a[1] as SoundName] ?? 1]];
      return [a];
    });
  for (const r of game.rules) r.do = withSpeaker(r.do);

  const built = nodes.map((n) => n.node);
  const bom = billOfMaterials(built);
  const electronicsUsd = Math.round(bom.reduce((s, l) => s + l.total, 0) * 100) / 100;
  const moving = built.filter((n) => n.kind !== "heart");
  const mode: LifePlan["mode"] = game.drive.length ? "game" : "show";
  const summary = moving.length
    ? `${moving.length} living part${moving.length === 1 ? "" : "s"} and a Heart: ${moving.map((n) => n.label).join(", ")}. ${mode === "game" ? "Play it with your phone as the controller." : "Your phone runs the show."}`
    : "Only a Heart so far: this design has no parts that can move or light up. Add buildings, a dragon, a ship, lamps or figures.";
  if (nodes.some((n) => n.full)) notes.push("A part used all its pins; extra effects were left out. Split it into two parts for more.");
  return { version: 1, title: model.title, mode, theme, summary, nodes: built, game, bom, electronicsUsd, notes };
}

function billOfMaterials(nodes: LifeNode[]): BomLine[] {
  const qty = new Map<ElecId, number>();
  const add = (id: ElecId, n: number) => n > 0 && qty.set(id, (qty.get(id) ?? 0) + n);
  let leds = 0;
  for (const n of nodes) {
    add("board", 1);
    add("usb_cable", 1);
    if (n.kind !== "heart") {
      add("power_bank", 1);
      add("breadboard", 1);
    }
    for (const p of n.ports) {
      if (p.part === "led_strip") leds += p.count ?? 1;
      else add(p.part, 1);
    }
  }
  add("led_strip", Math.max(leds ? 1 : 0, Math.ceil(leds / 60)));
  add("jumpers", Math.max(1, Math.ceil(nodes.length / 3)));
  return [...qty.entries()].map(([id, q]) => {
    const e = ELEC[id];
    return { id, name: e.name, qty: q, each: e.usd, total: Math.round(e.usd * q * 100) / 100, why: e.why };
  });
}

/** The C header the firmware includes: one entry per part, plus the game. Drop it into firmware/waku_node/. */
export function firmwareHeader(plan: LifePlan): string {
  const kindC: Record<PortKind, string> = { motor: "P_MOTOR", servo: "P_SERVO", switch: "P_SWITCH", leds: "P_LEDS", beam: "P_BEAM", button: "P_BUTTON", light: "P_LIGHT", touch: "P_TOUCH", analog: "P_ANALOG", display: "P_DISPLAY", sound: "P_SOUND" };
  const lines: string[] = [
    "// Generated by Bring to life for: " + plan.title.replace(/[\r\n]/g, " "),
    "// Put this file in firmware/waku_node/, set WAKU_ROLE to ROLE_GENERATED in waku_config.h,",
    "// set WAKU_NODE to the number of the part you are loading (0 = the Heart), then upload.",
    "#pragma once",
    "#ifndef WAKU_NODE",
    "#define WAKU_NODE 0",
    "#endif",
    "",
  ];
  plan.nodes.forEach((n, i) => {
    lines.push(`${i === 0 ? "#if" : "#elif"} WAKU_NODE == ${i}   // ${n.label}: ${n.hides}`);
    lines.push(`  #define NODE_NAME "${n.id}"`);
    const ports: Pick<LifePort, "name" | "kind" | "pin" | "count" | "invert">[] = n.ports.length ? n.ports : [{ name: "status", kind: "leds", pin: "D0", count: 8 }];
    lines.push("  static const PortDef PORTS[] = {");
    for (const p of ports) lines.push(`    {"${p.name}", ${kindC[p.kind]}, ${p.pin}, ${p.count ?? 0}, ${p.invert ? "true" : "false"}},`);
    lines.push("  };");
  });
  lines.push("#else", '  #error "WAKU_NODE is past the last part in this set"', "#endif", "");
  lines.push("#define HAS_GENERATED_GAME 1");
  lines.push(`static const char GAME_GENERATED[] PROGMEM = R"JSON(${JSON.stringify(plan.game, null, 1)})JSON";`);
  return lines.join("\n") + "\n";
}
