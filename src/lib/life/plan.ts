/**
 * Bring to life: turn any built design into a living set.
 *
 *   1. Understand (intent.ts): what the kit is and every ability it should have, from the prompt
 *      and, when there is one, the customer's photo.
 *   2. Hosts: each thing that does something (a house, the dragon, the car, the stadium) gets the
 *      real parts for its abilities: motors, lights, sensors, with where they sit in the model.
 *   3. Fewest boards (kit.ts): hosts that stand still and sit within wire reach of each other share
 *      one board; the Heart itself drives parts too. Anything that drives away keeps its own board.
 *   4. Fit, wiring and build steps (fit.ts): where every board, battery and module goes inside the
 *      bricks (or in a hidden bay the plan adds), every wire hole by hole, and the steps that slot
 *      the electronics into the instruction booklet.
 *   5. The game the Heart runs: phone controls, things that move on their own, and the rules.
 *
 * The output runs on the WAKU Engine v0 firmware in /firmware (see `firmwareHeader`).
 * Pure and deterministic: the same model, prompt and photo hints always give the same plan.
 */
import type { Model } from "../engine/build";
import { footprint, type Extra } from "../engine/extras";
import { ELEC, SOUND_TRACKS, type ElecId, type PortKind, type SoundName } from "./catalog";
import { ABILITY_LABEL, readIntent, type AbilityId, type KitIntent, type PhotoHints } from "./intent";
import { PINS, LIMITS } from "./hardware";
import { consolidate, overLimits } from "./kit";
import { fitKit, type BoardFit, type LifeStep, type BrickLine } from "./fit";
import { wireKit, type BoardWiring } from "./wiring";

export type { PortKind };

export interface Pt { x: number; y: number; z: number } // studs, studs, plates above the ground

export interface LifePort {
  name: string; // max 9 characters, unique on its node
  kind: PortKind;
  pin: string; // XIAO pin label, D0..D10
  count?: number; // LEDs on a strip
  invert?: boolean;
  part: ElecId;
  does: string; // plain words: what it does in the set
  ability?: AbilityId;
  at?: Pt; // where the module sits in the model
  host?: string; // the thing it belongs to (house, dragon...), when several share a board
}

export interface LifeNode {
  id: string; // radio name, max 11 characters
  label: string;
  kind: "heart" | "roller" | "spark";
  zone: string | null;
  at: { x: number; y: number }; // studs, where it hides in the model
  ports: LifePort[];
  hides: string; // where the board and power bank go
  /** The things this one board drives (after boards were shared). */
  hosts?: string[];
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

/** Contract v1.1 fields (id, label, node, port) plus how it's done and every port behind it. */
export interface LifeAbility { id: AbilityId; label: string; node: string; port?: string; asked: boolean; how: string; ports: string[] }

export interface LifePlan {
  version: 1 | 2;
  title: string;
  mode: "game" | "show";
  theme: "soccer" | "christmas" | "fantasy" | "town" | "general";
  summary: string;
  nodes: LifeNode[];
  game: WakuGame;
  bom: BomLine[];
  electronicsUsd: number;
  notes: string[];
  // version 2: understanding, fewest boards, fit, wiring and build steps
  intent?: KitIntent;
  abilities?: LifeAbility[];
  boardsBefore?: number; // boards before sharing
  fit?: BoardFit[];
  wiring?: BoardWiring[];
  buildSteps?: LifeStep[];
  /** Bricks the plan adds: hidden bays, the Roller base, Technic pins and axles for the motors. */
  addedBricks?: BrickLine[];
  checks?: { ok: boolean; problems: string[] };
}

export interface PlanOptions { photo?: PhotoHints | null }

const MAX_LEDS_PER_STRIP = 30;

const count = (xs: Extra[], ...kinds: string[]) => xs.filter((e) => kinds.includes(e.t)).length;
export const clampName = (s: string, n: number) => s.replace(/[^a-zA-Z0-9]/g, "").slice(0, n) || "part";

type ZoneKind = "house" | "tower" | "dragon" | "creature" | "vehicle" | "rocket" | "ship" | "gate" | "squad" | "other";

/** What a sub-assembly is, from its name, its label and the parts in it. */
function classify(g: string, label: string, xs: Extra[]): ZoneKind {
  const t = `${g} ${label}`.toLowerCase();
  if (/dragon/.test(t) || xs.some((e) => e.t === "dragon")) return "dragon";
  if (/monster|robot|troll|ogre|golem|creature|dino|beast/.test(t) || xs.some((e) => e.t === "monster")) return "creature";
  if (/rocket|shuttle/.test(t)) return "rocket";
  if (/ship|boat|galleon/.test(t)) return "ship";
  if (/\b(car\d*|truck|jeep|buggy|bus|tractor|train|kart|van|tank|race car|vehicle|sleigh)\b/.test(t)) return "vehicle";
  if (/tower|turret|lighthouse|windmill/.test(t)) return "tower";
  if (/gate/.test(t)) return "gate";
  if (/house|hall|home|shop|cottage|inn|church|building|cabin|castle|keep|school|garage|control|station|stand/.test(t) || xs.some((e) => e.t === "door" || e.t === "window" || e.t === "window tall")) return "house";
  if (xs.some((e) => e.t === "minifig")) return "squad";
  return "other";
}

function themeOf(prompt: string, extras: Extra[], intent: KitIntent): LifePlan["theme"] {
  const p = prompt.toLowerCase();
  if (intent.game === "soccer") return "soccer";
  if (/santa|christmas|xmas|sleigh|reindeer|snow|elf|gift/.test(p)) return "christmas";
  if (/dragon|wizard|castle|knight|spell|magic|witch|haunted|ghost/.test(p) || extras.some((e) => e.t === "dragon" || e.t === "spell orb" || e.t === "spell bolt")) return "fantasy";
  if (/town|village|city|street|house|shop/.test(p)) return "town";
  return "general";
}

/** One thing in the set that does something (a house, the dragon...), with its parts. */
export class Host {
  ports: LifePort[] = [];
  constructor(public id: string, public label: string, public kind: LifeNode["kind"], public zone: string | null, public at: Pt, public hides: string) {}
  /** Add a part. Pins are given out once boards are shared (kit.ts); here we only check it fits one board. */
  add(name: string, kind: PortKind, part: ElecId, does: string, extra: Partial<LifePort> = {}): LifePort | null {
    if (this.ports.some((p) => p.name === clampName(name, 9))) return null;
    const p: LifePort = { name: clampName(name, 9), kind, pin: "", part, does, at: this.at, host: this.label, ...(kind === "display" ? { count: 0x3c } : {}), ...extra };
    if (overLimits(this.kind, [...this.ports, p])) return null;
    this.ports.push(p);
    return p;
  }
  has(ability: AbilityId) {
    return this.ports.some((p) => p.ability === ability);
  }
  port(name: string) {
    return this.ports.find((p) => p.name === name);
  }
  get full() {
    return this.ports.length >= PINS.length;
  }
  get node(): LifeNode {
    return { id: this.id, label: this.label, kind: this.kind, zone: this.zone, at: { x: this.at.x, y: this.at.y }, ports: this.ports, hides: this.hides };
  }
}

/** Plan the electronics and the game for a built model. */
export function planLife(model: Model, prompt: string, opts: PlanOptions = {}): LifePlan {
  const extras = model.extras ?? [];
  const zones = model.zones ?? [];
  const intent = readIntent(prompt, opts.photo, model);
  const want = (a: AbilityId) => intent.abilities.includes(a);
  const theme = themeOf(`${prompt} ${intent.subject}`, extras, intent);
  const notes: string[] = [...intent.assumptions];
  const hosts: Host[] = [];
  const game: WakuGame = { name: model.title || "My set", controls: [], drive: [], loops: [], rules: [] };
  const wake: GameAction[] = [["sound", "wake"], ["say", `${model.title || "The set"} is awake.`]];
  const show: GameAction[] = [];
  const buttons: { id: string; label: string; big?: boolean; toggle?: boolean; player?: number; actions: GameAction[] }[] = [];
  const button = (b: (typeof buttons)[number]) => {
    if (!buttons.some((x) => x.id === b.id)) buttons.push(b);
  };
  const byGroup = (g: string) => extras.filter((e) => e.g === g);
  const ids = new Map<string, number>();
  const newId = (base: string) => {
    const n = (ids.get(base) ?? 0) + 1;
    ids.set(base, n);
    return clampName(`${base}${n}`, 11);
  };

  // ---- geometry helpers: where things are, in studs and plates
  const zoneTop = (z: { x0: number; y0: number; x1: number; y1: number }) => {
    let top = 0;
    for (const e of model.elements) if (e.x + e.w > z.x0 && e.x < z.x1 && e.y + e.d > z.y0 && e.y < z.y1) top = Math.max(top, (e.z + 1) * 3);
    for (const e of extras) {
      const [w, d] = footprint(e);
      if (e.x + w > z.x0 && e.x < z.x1 && e.y + d > z.y0 && e.y < z.y1) top = Math.max(top, e.z + 3);
    }
    return top;
  };
  const centre = (z: { x0: number; y0: number; x1: number; y1: number }): Pt => ({ x: Math.round((z.x0 + z.x1) / 2), y: Math.round((z.y0 + z.y1) / 2), z: Math.round(zoneTop(z) / 2) });
  const atOf = (xs: Extra[], kinds: string[], fallback: Pt, lift = 0): Pt => {
    const hit = xs.filter((e) => kinds.includes(e.t));
    if (!hit.length) return fallback;
    const c = hit.reduce((s, e) => {
      const [w, d] = footprint(e);
      return { x: s.x + e.x + w / 2, y: s.y + e.y + d / 2, z: s.z + e.z };
    }, { x: 0, y: 0, z: 0 });
    return { x: Math.round(c.x / hit.length), y: Math.round(c.y / hit.length), z: Math.round(c.z / hit.length) + lift };
  };
  const top = (p: Pt, z: number): Pt => ({ ...p, z });
  const modelTop = Math.max(3, ...model.elements.map((e) => (e.z + 1) * 3), ...extras.map((e) => e.z + 3));
  const modelCentre: Pt = { x: Math.round(model.dims.x / 2), y: Math.round(model.dims.y / 2), z: Math.round(modelTop / 2) };

  // ---- the Heart: always one, hidden in the largest building or under the set
  const houseZones = zones.filter((z) => classify(z.g, z.label, byGroup(z.g)) === "house");
  const heartHome = houseZones.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))[0] ?? null;
  const heart = new Host("heart", "Heart", "heart", heartHome?.g ?? null, heartHome ? top(centre(heartHome), 0) : top(modelCentre, 0), heartHome ? `Inside ${heartHome.label}, plugged into a USB charger` : "In the hidden bay, plugged into a USB charger");
  heart.add("speaker", "sound", "speaker", "Speaker: every sound comes from the set itself", { ability: "roar" });
  hosts.push(heart);

  // ---- soccer: two players on Rollers and a stadium with goals, whatever the model has
  if (theme === "soccer") {
    const w = model.dims.x, d = model.dims.y;
    for (const [i, side] of [[1, "orange"], [2, "cyan"]] as const) {
      const id = i === 1 ? "striker" : "rival";
      const nb = new Host(id, i === 1 ? "Striker (orange)" : "Rival (cyan)", "roller", null, { x: Math.round(w * (i === 1 ? 0.3 : 0.7)), y: Math.round(d / 2), z: 0 }, "Inside the player's body, on its Roller base");
      nb.add("wheelL", "motor", "servo_cont", "Left wheel", { ability: "drive" });
      nb.add("wheelR", "motor", "servo_cont", "Right wheel", { invert: true, ability: "drive" });
      nb.add("leg", "servo", "servo_pos", "Kicking leg at the hip", { ability: "kick", at: { ...nb.at, z: 6 } });
      nb.add("magnet", "switch", "magnet", "Dribble magnet in the boot", { ability: "grab", at: { ...nb.at, z: 1 } });
      nb.add("eyes", "leds", "led_strip", "Glowing eyes", { count: 2, ability: "glowEyes", at: { ...nb.at, z: 14 } });
      hosts.push(nb);
      wake.push(["fx", `${id}.eyes`, "solid", side === "orange" ? "#FF5B22" : "#2EE6FF", 0]);
    }
    const goals = extras.filter((e) => e.t === "goal");
    const stadiumAt: Pt = { x: Math.round(w / 2), y: 2, z: 3 };
    const st = new Host("stadium", "Stadium", "spark", zones.find((z) => /stand/i.test(z.label))?.g ?? null, stadiumAt, "Under the main stand");
    st.add("lights", "leds", "led_strip", "Floodlights along the stand", { count: 30, ability: "lights", at: atOf(extras, ["floodlight"], stadiumAt) });
    const gl = goals[0] ? atOf([goals[0]], ["goal"], stadiumAt) : { x: 1, y: Math.round(d / 2), z: 1 };
    const gr = goals[1] ? atOf([goals[1]], ["goal"], stadiumAt) : { x: w - 2, y: Math.round(d / 2), z: 1 };
    st.add("goalL", "beam", "beam", "Goal sensor, left goal", { ability: "goal", at: gl });
    st.add("goalR", "beam", "beam", "Goal sensor, right goal", { ability: "goal", at: gr });
    st.add("keeperL", "servo", "servo_pos", "Left goalkeeper", { at: gl });
    st.add("keeperR", "servo", "servo_pos", "Right goalkeeper", { at: gr });
    st.add("score", "display", "oled", "Scoreboard screen", { ability: "scoreboard", at: { ...stadiumAt, z: 9 } });
    hosts.push(st);
    game.controls.push({ type: "joystick", player: 0 }, { type: "joystick", player: 1 });
    game.drive.push({ player: 0, node: "striker", left: "wheelL", right: "wheelR", speed: 90 }, { player: 1, node: "rival", left: "wheelL", right: "wheelR", speed: 90 });
    for (const [suffix, id] of [["", "striker"], ["2", "rival"]] as const) {
      button({ id: `kick${suffix}`, label: "Kick", big: true, player: suffix ? 1 : 0, actions: [["set", `${id}.magnet`, 0], ["pulse", `${id}.leg`, 165, 220, 25], ["sound", "kick"]] });
      button({ id: `magnet${suffix}`, label: "Magnet", toggle: true, player: suffix ? 1 : 0, actions: [["toggle", `${id}.magnet`, 1]] });
    }
    game.loops.push({ node: "stadium", port: "keeperL", min: 55, max: 125, period: 3200 }, { node: "stadium", port: "keeperR", min: 55, max: 125, period: 2700 });
    wake.push(["fx", "stadium.lights", "sweep", "#2EE6FF", 1200], ["after", 1300, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]);
    game.rules.push(
      ...(["R", "L"] as const).map((s) => ({
        on: `beam:stadium.goal${s}`,
        do: [["score", s === "R" ? "orange" : "cyan", 1], ["fx", "stadium.lights", "flash", s === "R" ? "#FF5B22" : "#2EE6FF", 1800], ["sound", "goal"], ["say", `GOAL for ${s === "R" ? "orange" : "cyan"}!`], ["after", 1900, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]] as GameAction[],
      })),
    );
    if (!extras.some((e) => e.t === "minifig")) notes.push("This design has no players yet. The plan adds two Roller players and a stadium; ask for a soccer scene to get brick-built ones.");
  }

  // ---- every sub-assembly of the scene
  let fxHost: Host | null = null;
  const fx = () => {
    if (!fxHost) {
      fxHost = new Host(newId("fx"), "Effects", "spark", null, top(modelCentre, 0), "In the hidden bay");
      hosts.push(fxHost);
    }
    return fxHost;
  };
  const zoneHosts = new Map<string, Host>();
  const kinds = new Map<string, ZoneKind>();

  let squads = 0;
  for (const z of zones) {
    const xs = byGroup(z.g);
    const kind = classify(z.g, z.label, xs);
    kinds.set(z.g, kind);
    const at = centre(z);
    const ztop = zoneTop(z);
    if (kind === "house") {
      if (theme === "soccer") continue; // the stadium host already covers the stands
      const id = newId("house");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), `Inside ${z.label}, on the ground floor`);
      const win = count(xs, "window", "window tall");
      const lamps = count(xs, "lamp", "torch stand");
      nb.add("windows", "leds", "led_strip", `Lights behind ${win || "the"} window${win === 1 ? "" : "s"}`, { count: Math.min(MAX_LEDS_PER_STRIP, Math.max(2, win * 2 + lamps)), ability: "lights", at: atOf(xs, ["window", "window tall"], at) });
      if (count(xs, "door") || (z === heartHome && want("door"))) {
        nb.add("door", "servo", "servo_pos", "Front door that swings open", { ability: "door", at: atOf(xs, ["door"], top(at, 3)) });
        button({ id: `${id}door`, label: `Open ${z.label}`, actions: [["pulse", `${id}.door`, 100, 2500, 0], ["sound", "drop"]] });
      }
      if (nb.add("bell", "touch", "touch", "Doorbell: touch the door knocker", { ability: "touch", at: atOf(xs, ["door"], top(at, 3)) })) {
        game.rules.push({ on: `touch:${id}.bell`, do: [["fx", `${id}.windows`, "flash", "#FFF6EC", 800], ["sound", "bells"], ["say", `Someone rang at ${z.label}.`]] });
      }
      if (theme === "christmas") {
        nb.add("chimney", "beam", "beam", "Chimney sensor: notices a gift landing", { ability: "goal", at: top(at, ztop) });
        game.rules.push({ on: `beam:${id}.chimney`, do: [["fx", `${id}.windows`, "solid", "#FFB347", 0], ["sound", "bells"], ["say", `A gift landed in ${z.label}!`]] });
        wake.push(["fx", `${id}.windows`, "solid", "#1A0C06", 0]);
      } else {
        wake.push(["fx", `${id}.windows`, "breathe", "#FFB347", 0]);
      }
      show.push(["fx", `${id}.windows`, "flash", "#FFC933", 900]);
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "tower") {
      const id = newId("tower");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), `Inside the base of ${z.label}`);
      nb.add("beacon", "leds", "led_strip", "Beacon and window lights", { count: Math.min(MAX_LEDS_PER_STRIP, 4 + count(xs, "window", "window tall") * 2), ability: "lights", at: top(at, ztop - 2) });
      if (/lighthouse/i.test(`${z.label} ${prompt}`) || want("beacon")) {
        nb.add("lamp", "motor", "servo_cont", "Turns the beacon lamp round on a turntable", { ability: "beacon", at: top(at, ztop - 6) });
        wake.push(["set", `${id}.lamp`, 30]);
      } else {
        nb.add("flag", "servo", "servo_pos", "Flag that waves on top", { ability: "flag", at: top(at, ztop) });
        game.loops.push({ node: id, port: "flag", min: 60, max: 120, period: 1400 });
      }
      wake.push(["fx", `${id}.beacon`, "breathe", "#FFC933", 0]);
      show.push(["fx", `${id}.beacon`, "flash", "#FF5B22", 900]);
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "dragon") {
      const id = newId("dragon");
      const dragon = xs.find((e) => e.t === "dragon");
      const body = dragon ? atOf([dragon], ["dragon"], at) : at;
      const nb = new Host(id, z.label, "spark", z.g, top(body, 0), "In the hill under the dragon; its axles run up into the body");
      nb.add("wings", "servo", "servo_pos", "Both wings, through one cross-axle across the body", { ability: "flap", at: top(body, body.z + 9) });
      nb.add("eyes", "leds", "led_strip", "Glowing eyes", { count: 2, ability: "glowEyes", at: top(body, body.z + 15) });
      const fire = want("fireBreath") || count(xs, "fire breath", "flame") > 0;
      if (fire) nb.add("fire", "leds", "led_strip", "Fire breath that flickers", { count: 6, ability: "fireBreath", at: top(body, body.z + 12) });
      const smoke = want("smoke") ? nb.add("smoke", "switch", "mist", "Smoke from the nostrils (cool water mist)", { ability: "smoke", at: top(body, body.z + 12) }) : null;
      const shake = want("rumble") ? nb.add("rumble", "switch", "rumble", "Ground rumble when it roars", { ability: "rumble", at: top(body, 1) }) : null;
      game.loops.push({ node: id, port: "wings", min: 70, max: 110, period: 1800 });
      wake.push(["fx", `${id}.eyes`, "solid", "#FFC933", 0]);
      const roar: GameAction[] = [["fx", `${id}.eyes`, "flash", "#FF2010", 1500], ["pulse", `${id}.wings`, 160, 600, 90], ["sound", "roar"], ["say", "ROAR!"]];
      if (smoke) roar.push(["pulse", `${id}.smoke`, 1, 2500, 0]);
      if (shake) roar.push(["pulse", `${id}.rumble`, 1, 900, 0]);
      if (fire) roar.push(["fx", `${id}.fire`, "flash", "#FF5B22", 1500]);
      roar.push(["after", 1600, [["fx", `${id}.eyes`, "solid", "#FFC933", 0]]]);
      button({ id: `${id}roar`, label: fire ? "Breathe fire" : "Dragon roar", big: true, actions: roar });
      show.push(...roar.filter((a) => a[0] === "fx"));
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "creature") {
      const id = newId("beast");
      const monster = xs.find((e) => e.t === "monster");
      const body = monster ? atOf([monster], ["monster"], at) : at;
      const nb = new Host(id, z.label, "spark", z.g, top(body, 0), "In the hill under it; an axle turns the head");
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "vehicle") {
      const id = newId("car");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), `In the chassis of ${z.label}`);
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "rocket") {
      const id = newId("rocket");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), `In the launch pad under ${z.label}`);
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "ship") {
      const id = newId("ship");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), "Below deck");
      nb.add("rock", "servo", "servo_pos", "Rocks the ship on the waves (the hull sits on a pivot)", { ability: "rock", at: top(at, 1) });
      nb.add("lantern", "leds", "led_strip", "Deck lanterns", { count: 4, ability: "lights", at: atOf(xs, ["lamp"], top(at, ztop - 3)) });
      game.loops.push({ node: id, port: "rock", min: 80, max: 100, period: 2600 });
      wake.push(["fx", `${id}.lantern`, "breathe", "#FFB347", 0]);
      button({ id: `${id}storm`, label: "Storm!", actions: [["fx", `${id}.lantern`, "flash", "#2EE6FF", 1200], ["pulse", `${id}.rock`, 130, 500, 90], ["sound", "storm"]] });
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "gate") {
      const id = newId("gate");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), `Inside ${z.label}, beside the opening`);
      nb.add("gate", "servo", "servo_pos", "Gate that swings open and shut", { ability: "door", at: top(at, 3) });
      button({ id: `${id}open`, label: `Open ${z.label}`, actions: [["pulse", `${id}.gate`, 100, 3000, 0], ["sound", "drop"]] });
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    } else if (kind === "squad" && theme !== "soccer") {
      const figs = count(xs, "minifig");
      if (!figs || squads >= 2) continue;
      squads++;
      const id = newId("squad");
      const nb = new Host(id, z.label, "spark", z.g, top(at, 0), "Under the squad's turntable base");
      nb.add("turn", "motor", "servo_cont", `Turntable under ${figs} figure${figs === 1 ? "" : "s"}: they turn to face you`, { ability: "spin", at: top(at, 1) });
      nb.add("spot", "leds", "led_strip", "Spotlight on the squad", { count: 4, ability: "lights", at: top(at, 9) });
      game.loops.push({ node: id, port: "turn", min: -25, max: 25, period: 4000 });
      wake.push(["fx", `${id}.spot`, "solid", "#FFF6EC", 0]);
      notes.push(`${z.label}: minifigures are too small for motors, so the squad stands on a turntable that turns them together.`);
      hosts.push(nb);
      zoneHosts.set(z.g, nb);
    }
  }

  // ---- the main thing the customer asked for: it gets every ability not covered yet
  const subjectRe = new RegExp(intent.subject.split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/[^a-z]/g, "")).filter(Boolean).join("|") || "^$", "i");
  const wantKinds: Record<KitIntent["body"], ZoneKind[]> = {
    vehicle: ["vehicle"], creature: ["creature", "dragon", "squad"], flyer: ["dragon", "creature"], building: ["house", "gate"], tower: ["tower", "house"],
    boat: ["ship"], rocket: ["rocket", "tower"], arena: [], scene: ["house", "tower"], object: ["house", "other"],
  };
  // a zone named for the subject first (even if nothing in it was alive yet), then a zone of the right kind
  const zoneFor =
    zones.find((z) => subjectRe.test(z.label) && zoneHosts.has(z.g)) ??
    zones.find((z) => subjectRe.test(z.label) && !/keeper|crew|driver|people|figure|path|trees/i.test(z.label)) ??
    zones.find((z) => wantKinds[intent.body].includes(kinds.get(z.g)!) && zoneHosts.has(z.g));
  let main: Host;
  if (theme === "soccer") main = hosts.find((h) => h.id === "stadium")!;
  else if (zoneFor && zoneHosts.has(zoneFor.g)) main = zoneHosts.get(zoneFor.g)!;
  else if (zoneFor) {
    main = new Host(newId(clampName(intent.subject.split(/\s+/).pop() ?? "main", 8).toLowerCase()), zoneFor.label, "spark", zoneFor.g, top(centre(zoneFor), 0), `Under ${zoneFor.label}`);
    hosts.push(main);
    zoneHosts.set(zoneFor.g, main);
  } else {
    const base = clampName(intent.subject.split(/\s+/).pop() ?? "model", 8).toLowerCase();
    main = new Host(newId(base), model.title || "Model", "spark", null, top(modelCentre, 0), "In the hidden bay under the model");
    hosts.push(main);
  }
  const m = main;
  // a tower's beacon and flag go on its highest point, wherever that is
  const peak = model.elements.reduce((b, e) => (e.z > b.z ? { x: e.x, y: e.y, z: e.z } : b), { x: modelCentre.x, y: modelCentre.y, z: -1 });
  const mid = m.at;
  const mTop = zoneFor ? zoneTop(zoneFor) : modelTop;
  const peakAt: Pt = intent.body === "tower" && !(zoneFor && kinds.get(zoneFor.g) === "tower") && peak.z >= 0 ? { x: peak.x, y: peak.y, z: (peak.z + 1) * 3 } : { ...mid, z: mTop };
  const covered = (a: AbilityId) => hosts.some((h) => h.has(a));
  // abilities of the whole set (one is enough anywhere); the rest belong to the main thing itself
  const SET_WIDE: AbilityId[] = ["snow", "music", "night", "scoreboard", "goal", "roar", "kick", "spin"];
  const done = (a: AbilityId) => (SET_WIDE.includes(a) ? covered(a) : m.has(a));
  const ref = (p: string) => `${m.id}.${p}`;
  const roarActs: GameAction[] = [];

  for (const a of intent.abilities) {
    if (done(a)) continue;
    if (a === "roar" || a === "music" || a === "kick" || a === "goal" && theme === "soccer") continue; // the Heart's speaker and the soccer plan cover these
    switch (a) {
      case "drive": {
        if (theme === "soccer") break;
        m.kind = "roller";
        m.hides = "In the Roller base under it, with the drive wheels";
        m.add("wheelL", "motor", "servo_cont", "Left drive wheel", { ability: "drive", at: { ...mid, z: 2 } });
        m.add("wheelR", "motor", "servo_cont", "Right drive wheel", { invert: true, ability: "drive", at: { ...mid, z: 2 } });
        game.controls.unshift({ type: "joystick", player: 0 });
        game.drive.push({ player: 0, node: m.id, left: "wheelL", right: "wheelR", speed: 85 });
        if (intent.players === 2) {
          const rv = new Host("rival", `Rival ${intent.subject}`, "roller", null, { x: Math.min(model.dims.x - 4, mid.x + 8), y: mid.y, z: 0 }, "In its own Roller base");
          rv.add("wheelL", "motor", "servo_cont", "Left drive wheel", { ability: "drive" });
          rv.add("wheelR", "motor", "servo_cont", "Right drive wheel", { invert: true, ability: "drive" });
          rv.add("lights", "leds", "led_strip", "Headlights and tail lights", { count: 4, ability: "lights" });
          hosts.push(rv);
          game.controls.push({ type: "joystick", player: 1 });
          game.drive.push({ player: 1, node: "rival", left: "wheelL", right: "wheelR", speed: 85 });
          wake.push(["fx", "rival.lights", "solid", "#2EE6FF", 0]);
          notes.push(`Two players: a second ${intent.subject} with its own Roller base. The second phone opens http://192.168.4.1/?p=2.`);
        }
        break;
      }
      case "flap":
        if (m.add("wings", "servo", "servo_pos", "Both wings, through one cross-axle across the body", { ability: a, at: { ...mid, z: Math.round(mTop * 0.6) } })) {
          game.loops.push({ node: m.id, port: "wings", min: 70, max: 110, period: 1800 });
          roarActs.push(["pulse", ref("wings"), 160, 600, 90]);
        }
        break;
      case "turnHead":
        if (m.add("head", "servo", "servo_pos", "Head that turns to look around", { ability: a, at: { ...mid, z: Math.round(mTop * 0.8) } })) game.loops.push({ node: m.id, port: "head", min: 60, max: 120, period: 3000 });
        break;
      case "wave":
        if (m.add("arm", "servo", "servo_pos", intent.body === "creature" && /dog|cat|puppy|retriever|terrier/.test(intent.subject) ? "Tail that wags" : "Arm that waves", { ability: a, at: { ...mid, z: Math.round(mTop * 0.6) } })) {
          const tail = /dog|cat|puppy|retriever|terrier/.test(intent.subject);
          button({ id: "wave", label: tail ? "Wag" : "Wave", actions: [["pulse", ref("arm"), 150, 400, 30], ["after", 450, [["pulse", ref("arm"), 150, 400, 30]]], ["after", 900, [["pulse", ref("arm"), 150, 400, 30]]]] });
        }
        break;
      case "glowEyes":
        if (m.add("eyes", "leds", "led_strip", "Glowing eyes", { count: 2, ability: a, at: { ...mid, z: Math.round(mTop * 0.85) } })) wake.push(["fx", ref("eyes"), "solid", intent.body === "creature" ? "#2EE6FF" : "#FFC933", 0]);
        break;
      case "fireBreath":
        if (m.add("fire", "leds", "led_strip", "Fire breath that flickers", { count: 6, ability: a, at: { ...mid, z: Math.round(mTop * 0.7) } })) roarActs.push(["fx", ref("fire"), "flash", "#FF5B22", 1500]);
        break;
      case "smoke":
        if (m.add("smoke", "switch", "mist", intent.body === "vehicle" || intent.body === "rocket" ? "Exhaust smoke (cool water mist)" : "Smoke and fog (cool water mist)", { ability: a, at: { ...mid, z: Math.round(mTop * 0.7) } })) {
          roarActs.push(["pulse", ref("smoke"), 1, 2500, 0]);
          if (intent.body !== "rocket" && intent.body !== "flyer") button({ id: "smoke", label: "Smoke", toggle: true, actions: [["toggle", ref("smoke"), 1]] });
        }
        break;
      case "lights": {
        const n = intent.body === "vehicle" ? 6 : Math.min(MAX_LEDS_PER_STRIP, Math.max(6, Math.round((model.dims.x + model.dims.y) / 4)));
        if (m.add("lights", "leds", "led_strip", intent.body === "vehicle" ? "Headlights, tail lights and a flashing beacon" : intent.body === "creature" || intent.body === "flyer" ? "Glow from inside the body" : "Lights in the windows and lamps", { count: n, ability: a, at: { ...mid, z: Math.round(mTop * 0.5) } })) {
          wake.push(["fx", ref("lights"), intent.body === "vehicle" ? "solid" : "breathe", /haunted|ghost|spooky/.test(prompt.toLowerCase()) ? "#7CFF6B" : intent.body === "vehicle" ? "#FFF6EC" : "#FFB347", 0]);
          show.push(["fx", ref("lights"), "flash", "#FFC933", 900]);
        }
        break;
      }
      case "beacon":
        if (m.add("lamp", "motor", "servo_cont", "Turns the beacon lamp round on a turntable", { ability: a, at: { ...peakAt, z: Math.max(3, peakAt.z - 6) } })) {
          m.add("light", "leds", "led_strip", "The beacon's bright lamp", { count: 3, ability: "lights", at: { ...peakAt, z: Math.max(3, peakAt.z - 3) } });
          wake.push(["set", ref("lamp"), 30], ["fx", ref("light"), "solid", "#FFF6EC", 0]);
        }
        break;
      case "spin":
        if (m.add("spin", "motor", "servo_cont", "Turntable that spins it round", { ability: a, at: { ...mid, z: 1 } })) button({ id: "spin", label: "Spin", toggle: true, actions: [["toggle", ref("spin"), 45]] });
        break;
      case "siren": {
        const light = m.port("lights") ?? m.add("lights", "leds", "led_strip", "Flashing emergency lights", { count: 4, ability: "lights", at: { ...mid, z: mTop } });
        if (light) button({ id: "siren", label: "Siren", big: true, actions: [["fx", ref(light.name), "flash", "#FF2010", 2500], ["sound", "siren"], ["after", 2600, [["fx", ref(light.name), "solid", "#FFF6EC", 0]]]] });
        break;
      }
      case "door":
        if (m.add("door", "servo", "servo_pos", "Door that swings open", { ability: a, at: { ...mid, z: 3 } })) button({ id: "door", label: "Open the door", actions: [["pulse", ref("door"), 100, 2500, 0], ["sound", "drop"]] });
        break;
      case "rock":
        if (m.add("rock", "servo", "servo_pos", "Rocks it on the waves (it sits on a pivot)", { ability: a, at: { ...mid, z: 1 } })) game.loops.push({ node: m.id, port: "rock", min: 80, max: 100, period: 2600 });
        break;
      case "launch":
        if (m.add("launch", "switch", "solenoid", "Launch kicker under the pad", { ability: a, at: { ...mid, z: 1 } })) {
          const go: GameAction[] = [["say", "3..."], ["after", 1000, [["say", "2..."]]], ["after", 2000, [["say", "1..."]]], ["after", 3000, [["pulse", ref("launch"), 1, 250, 0], ["sound", "launch"], ["say", "Lift-off!"], ...roarActs]]];
          button({ id: "launch", label: "Launch!", big: true, actions: go });
        }
        break;
      case "cannon":
        if (m.add("cannon", "leds", "led_strip", "Muzzle flash in the cannon", { count: 1, ability: a, at: { ...mid, z: Math.round(mTop * 0.5) } })) {
          const recoil = m.add("recoil", "switch", "solenoid", "Recoil: pushes the cannon back a stud", { ability: a, at: { ...mid, z: Math.round(mTop * 0.5) } });
          button({ id: "fire", label: "Fire!", big: true, actions: [["fx", ref("cannon"), "flash", "#FFC933", 300], ...(recoil ? [["pulse", ref("recoil"), 1, 150, 0] as GameAction] : []), ["sound", "launch"]] });
        }
        break;
      case "grab":
        if (m.add("magnet", "switch", "magnet", "Magnet that picks things up", { ability: a, at: { ...mid, z: 1 } })) button({ id: "magnet", label: "Magnet", toggle: true, actions: [["toggle", ref("magnet"), 1]] });
        break;
      case "goal": {
        const host = intent.game === "race" ? fx() : m;
        if (host.add("gate", "beam", "beam", intent.game === "race" ? "Finish line sensor" : "Sensor that notices things passing", { ability: a, at: intent.game === "race" ? { x: 2, y: Math.round(model.dims.y / 2), z: 1 } : { ...mid, z: 1 } })) {
          const team = intent.game === "race" ? "laps" : "points";
          game.rules.push({ on: `beam:${host.id}.gate`, do: [["score", team, 1], ["sound", intent.game === "race" ? "cheer" : "goal"], ["say", intent.game === "race" ? "Lap!" : "Got one!"]] });
        }
        break;
      }
      case "scoreboard":
        (m.port("lights") ? m : fx()).add("score", "display", "oled", "Score screen", { ability: a, at: { ...mid, z: mTop } });
        break;
      case "touch":
        if (m.add("touch", "touch", "touch", intent.body === "creature" ? "Pat it on the back" : "Touch point", { ability: a, at: { ...mid, z: Math.round(mTop * 0.7) } })) {
          const eyes = m.port("eyes") ?? m.port("lights");
          game.rules.push({ on: `touch:${m.id}.touch`, do: [...(eyes ? [["fx", ref(eyes.name), "flash", "#FFC933", 900] as GameAction] : []), ...(m.port("arm") ? [["pulse", ref("arm"), 150, 400, 30] as GameAction] : []), ["sound", intent.body === "creature" ? "roar" : "bells"], ["say", `${model.title || "It"} noticed you.`]] });
        }
        break;
      case "shake":
        if (m.add("tilt", "button", "tilt", "Notices when it's knocked or picked up", { ability: a, at: { ...mid, z: 2 } })) game.rules.push({ on: `button:${m.id}.tilt`, do: [["sound", "drop"], ["say", "Whoa!"]] });
        break;
      case "night":
        if (m.add("dark", "analog", "light_sensor", "Light sensor: wakes up the set when the room goes dark", { ability: a, invert: true, count: 30, at: { ...mid, z: mTop } })) game.rules.push({ on: `sensor:${m.id}.dark`, do: show.length ? [...show] : [["sound", "spell"]] });
        break;
      case "rumble":
        if (m.add("rumble", "switch", "rumble", "Shakes the ground", { ability: a, at: { ...mid, z: 1 } })) roarActs.push(["pulse", ref("rumble"), 1, 900, 0]);
        break;
      case "snow": {
        if (covered("snow")) break;
        const h = fx();
        if (h.add("snow", "switch", "mist", "Snow haze (cool water mist)", { ability: a })) {
          h.add("wind", "light", "fan", "Fan that blows the haze across the set", { ability: a });
          button({ id: "snow", label: "Snow", toggle: true, actions: [["toggle", `${h.id}.snow`, 1], ["toggle", `${h.id}.wind`, 60]] });
        }
        break;
      }
      case "flag":
        if (m.add("flag", "servo", "servo_pos", "Flag that waves on top", { ability: a, at: peakAt })) game.loops.push({ node: m.id, port: "flag", min: 60, max: 120, period: 1400 });
        break;
      case "lift":
        if (m.add("lift", "servo", "linear_servo", "Lifts up and down", { ability: a, at: { ...mid, z: Math.round(mTop * 0.5) } })) button({ id: "lift", label: "Lift", actions: [["pulse", ref("lift"), 170, 2000, 10]] });
        break;
      case "propeller":
        if (m.add("prop", "motor", "servo_cont", "Spinning propeller or rotor", { ability: a, at: { ...mid, z: Math.round(mTop * 0.7) } })) wake.push(["set", ref("prop"), 60]);
        break;
    }
  }
  // the main thing's own big button: roar for creatures and dragons, otherwise its effects
  if (roarActs.length && !buttons.some((b) => b.big && /roar|fire|launch/i.test(b.label))) {
    const eyes = m.port("eyes") ?? m.port("fire");
    const flyer = intent.body === "flyer" || intent.body === "creature";
    if (flyer) button({ id: "roar", label: m.port("fire") ? "Breathe fire" : "Roar", big: true, actions: [...(eyes ? [["fx", ref(eyes.name), "flash", "#FF2010", 1500] as GameAction] : []), ...roarActs, ["sound", "roar"], ["say", "ROAR!"]] });
    else if (intent.body === "vehicle" || intent.body === "boat") button({ id: "boom", label: "Go!", big: true, actions: [...roarActs, ["sound", "launch"]] });
  }
  if (intent.body === "creature" && !buttons.some((b) => b.id === "roar") && m.port("eyes")) {
    button({ id: "hello", label: /dog|puppy|retriever|terrier/.test(intent.subject) ? "Bark" : "Say hello", big: true, actions: [["fx", ref("eyes"), "flash", "#FFC933", 1200], ...(m.port("head") ? [["pulse", ref("head"), 150, 500, 90] as GameAction] : []), ["sound", /dog|puppy|retriever/.test(intent.subject) ? "roar" : "bells"]] });
  }

  // ---- small glowing details anywhere: lamps, torches, fires, crystals, spells, cauldrons, Christmas trees
  const lit = new Set([...zoneHosts.entries()].filter(([, h]) => h.ports.some((p) => p.kind === "leds")).map(([g]) => g));
  const glow = extras.filter((e) => ["lamp", "torch stand", "campfire", "flame", "crystal", "crystal cluster", "spell orb", "spell bolt", "cauldron"].includes(e.t) && !(e.g && lit.has(e.g)));
  if (glow.length) {
    const nb = fx();
    if (nb.add("glow", "leds", "led_strip", `${glow.length} glowing detail${glow.length === 1 ? "" : "s"}: lamps, fires, crystals, spells`, { count: Math.min(MAX_LEDS_PER_STRIP, glow.length), ability: "lights", at: atOf(glow, glow.map((e) => e.t), modelCentre) })) {
      wake.push(["fx", `${nb.id}.glow`, "breathe", theme === "fantasy" ? "#B05CFF" : "#FFB347", 0]);
      if (theme === "fantasy") button({ id: "spell", label: "Cast a spell", actions: [["fx", `${nb.id}.glow`, "flash", "#2EE6FF", 1400], ["sound", "spell"], ["after", 1500, [["fx", `${nb.id}.glow`, "breathe", "#B05CFF", 0]]]] });
    }
  }
  const trees = extras.filter((e) => e.t === "pine tree");
  if (theme === "christmas") {
    const nb = fx();
    if (trees.length && nb.add("trees", "leds", "led_strip", "Christmas tree lights", { count: Math.min(MAX_LEDS_PER_STRIP, trees.length * 8), ability: "lights", at: atOf(trees, ["pine tree"], modelCentre) })) wake.push(["fx", `${nb.id}.trees`, "rainbow", "#000000", 0]);
    if (!covered("snow") && nb.add("snow", "switch", "mist", "Snow haze from under the trees (cool water mist)", { ability: "snow" })) {
      nb.add("wind", "light", "fan", "Fan that blows the haze across the village", { ability: "snow" });
      button({ id: "snow", label: "Snow", toggle: true, actions: [["toggle", `${nb.id}.snow`, 1], ["toggle", `${nb.id}.wind`, 60]] });
    }
  }
  // Santa's sleigh flies round a track loop on pillars and drops gifts down chimneys
  if (theme === "christmas" && /sleigh|santa/i.test(prompt)) {
    const sl = new Host("sleigh", "Santa's sleigh", "roller", null, { x: Math.round(model.dims.x / 2), y: 3, z: 12 }, "In the carriage under the sleigh, riding the track loop");
    sl.add("carriage", "motor", "servo_cont", "Drives the sleigh round the track loop on pillars", { ability: "drive" });
    sl.add("latch", "servo", "servo_pos", "Trapdoor that drops a gift", { ability: "launch" });
    sl.add("nose", "leds", "led_strip", "Rudolph's glowing red nose", { count: 1, ability: "glowEyes" });
    hosts.push(sl);
    wake.push(["fx", "sleigh.nose", "solid", "#FF2010", 0]);
    button({ id: "fly", label: "Fly the sleigh", big: true, toggle: true, actions: [["toggle", "sleigh.carriage", 40], ["sound", "hoho"]] });
    button({ id: "drop", label: "Drop a gift", actions: [["pulse", "sleigh.latch", 150, 600, 30], ["sound", "drop"]] });
    notes.push("The sleigh rides a carriage round a loop of brick train track on pillars, over the roofs; each chimney's sensor notices a gift landing.");
  }
  if (want("music") && !buttons.some((b) => b.id === "music")) button({ id: "music", label: "Music", actions: [["sound", theme === "christmas" ? "bells" : "cheer"]] });

  // ---- a show button that plays every part at once
  if (show.length) button({ id: "show", label: "Play the show", big: !buttons.some((b) => b.big), actions: [...show, ["sound", "bells"]] });
  for (const b of buttons) {
    game.controls.push({ type: "button", id: b.id, label: b.label, big: b.big, toggle: b.toggle, ...(b.player !== undefined ? { player: b.player } : {}) });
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

  // ---- fewest boards, then fit, wiring and build steps
  const live = hosts.filter((h) => h.ports.length || h.kind === "heart");
  const before = live.length;
  // the kit's other boards are given out in order of value, Heart + 2 by default (contract): effects and
  // figure turntables go first when a set runs over
  const shared = consolidate(live.map((h) => h.node), game);
  const fit = fitKit(model, shared.nodes, intent, theme);
  const wiring = wireKit(shared.nodes, fit.fits);
  notes.push(...shared.notes, ...fit.notes, ...wiring.notes);
  const banks = shared.nodes.filter((n) => n.kind !== "heart").length;
  if (banks) notes.push(`Bring ${banks === 1 ? "a USB power bank" : `${banks} USB power banks`} (about 5,000 mAh, 2 A) for the part${banks === 1 ? "" : "s"} that ${banks === 1 ? "isn't" : "aren't"} on the Heart's charger: no batteries come in the box.`);

  const built = shared.nodes;
  const bom = billOfMaterials(built, fit.fits);
  const electronicsUsd = Math.round(bom.reduce((s, l) => s + l.total, 0) * 100) / 100;
  const moving = built.filter((n) => n.kind !== "heart");
  const mode: LifePlan["mode"] = game.drive.length ? "game" : "show";
  const abilities: LifeAbility[] = intent.abilities.map((a) => {
    const ports = built.flatMap((n) => n.ports.filter((p) => p.ability === a || ((a === "roar" || a === "music") && p.kind === "sound") || (a === "siren" && p.kind === "leds" && game.rules.some((r) => r.on === "btn:siren" && JSON.stringify(r.do).includes(`"${n.id}.${p.name}"`)))).map((p) => `${n.id}.${p.name}`));
    const how = ports.length ? built.flatMap((n) => n.ports.filter((p) => ports.includes(`${n.id}.${p.name}`)).map((p) => `${p.does} (${ELEC[p.part].name.toLowerCase()})`)).slice(0, 3).join("; ") : a === "music" ? "The Heart's speaker" : "Not fitted";
    const [node, port] = (ports[0] ?? "heart").split(".");
    return { id: a, label: ABILITY_LABEL[a], node, ...(port ? { port } : {}), asked: intent.asked.includes(a), how, ports };
  });
  const missing = abilities.filter((a) => a.asked && !a.ports.length);
  if (missing.length) notes.push(`Not fitted: ${missing.map((a) => a.label.toLowerCase()).join(", ")}. The board ran out of pins or the plan has no part for it yet.`);
  const boards = built.length;
  const summary = moving.length || built[0]?.ports.length > 1
    ? `${boards} board${boards === 1 ? "" : "s"} bring${boards === 1 ? "s" : ""} it to life: ${abilities.filter((a) => a.ports.length).map((a) => a.label.toLowerCase()).slice(0, 5).join(", ")}. ${mode === "game" ? "Play it with your phone as the controller." : "Your phone runs the show."}`
    : "Only a Heart so far: this design has no parts that can move or light up. Add buildings, a dragon, a ship, lamps or figures.";
  const problems = [...wiring.problems, ...fit.problems];
  return {
    version: 2, title: model.title, mode, theme, summary, nodes: built, game, bom, electronicsUsd, notes: [...new Set(notes)],
    intent, abilities, boardsBefore: before, fit: fit.fits, wiring: wiring.boards, buildSteps: fit.steps, addedBricks: fit.bricks,
    checks: { ok: problems.length === 0, problems },
  };
}

function billOfMaterials(nodes: LifeNode[], fits: BoardFit[]): BomLine[] {
  const qty = new Map<ElecId, number>();
  const add = (id: ElecId, n: number) => n > 0 && qty.set(id, (qty.get(id) ?? 0) + n);
  let leds = 0;
  for (const n of nodes) {
    add("board", 1);
    add("usb_cable", 1);
    add("breadboard", 1);
    if (n.kind === "heart") add("wall_adapter", 1); // parts that move bring their own USB power bank (no batteries in the box)
    if (n.ports.some((p) => p.kind === "motor" || p.kind === "servo" || p.kind === "switch")) add("capacitor", 1);
    if (n.ports.some((p) => p.kind === "leds")) add("diode", 1);
    add("resistor", n.ports.filter((p) => p.kind === "leds" || p.kind === "sound").length);
    if (n.kind === "roller") add("wheels", 1);
    if (n.ports.some((p) => p.name === "carriage")) add("track_loop", 1);
    add("mosfet", n.ports.filter((p) => p.part === "fan" || p.part === "mist").length);
    for (const p of n.ports) {
      if (p.part === "led_strip") leds += p.count ?? 1;
      else add(p.part, 1);
    }
  }
  for (const f of fits) add("servo_ext", f.parts.reduce((s, p) => s + (p.cable.includes("two 30 cm") ? 2 : p.cable.includes("extension") ? 1 : 0), 0));
  add("led_strip", Math.max(leds ? 1 : 0, Math.ceil(leds / 60)));
  add("jumpers", Math.max(1, Math.ceil(nodes.length / 2)));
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
    `// ${plan.nodes.length} board${plan.nodes.length === 1 ? "" : "s"}: ${plan.nodes.map((n, i) => `${i} = ${n.id}`).join(", ")}`,
    "#pragma once",
    "#ifndef WAKU_NODE",
    "#define WAKU_NODE 0",
    "#endif",
    "",
  ];
  plan.nodes.forEach((n, i) => {
    lines.push(`${i === 0 ? "#if" : "#elif"} WAKU_NODE == ${i}   // ${n.label}: ${n.hides.replace(/[\r\n]/g, " ")}`);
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

export { LIMITS };
