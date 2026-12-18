/**
 * What one phone shows for one kit: made from the kit's game file, so every set the engine designs
 * gets its own controller without anyone drawing it.
 *
 * - A joystick when this player drives something (the game's `drive` list, or a joystick control).
 * - One button per `btn:` rule; the first big one becomes the hero button.
 * - Sliders for ports a person sets by hand (`{type:"slider", target:"node.port"}`).
 * - An icon for each button from its words, and a colour per team for the scoreboard.
 */
import type { PlayControl, PlayGame } from "./protocol";

export interface Deck {
  joystick: boolean;
  hero: PlayControl | null;
  buttons: PlayControl[];
  sliders: PlayControl[];
}

export function deckFor(game: { controls: PlayControl[]; drive?: PlayGame["drive"]; rules?: { on: string }[] }, player: number): Deck {
  const controls = game.controls?.length ? game.controls : derive(game);
  const drives = (game.drive ?? []).some((d) => d.player === player);
  const joyCtl = controls.some((c) => c.type === "joystick" && (c.player ?? 0) === player);
  const anyJoy = controls.some((c) => c.type === "joystick");
  const joystick = drives || joyCtl || (player === 0 && anyJoy);
  const buttons = controls.filter((c) => c.type === "button" && c.id);
  const sliders = controls.filter((c) => c.type === "slider" && c.id && c.target);
  const heroIdx = buttons.findIndex((b) => b.big);
  const hero = heroIdx >= 0 ? buttons[heroIdx] : joystick ? buttons[0] ?? null : null;
  return { joystick, hero, buttons: buttons.filter((b) => b !== hero), sliders };
}

/** A game file with no controls still gets some: a joystick per driver and a button per `btn:` rule. */
function derive(game: { drive?: PlayGame["drive"]; rules?: { on: string }[] }): PlayControl[] {
  const out: PlayControl[] = [];
  if ((game.drive ?? []).length) out.push({ type: "joystick", player: 0 });
  for (const r of game.rules ?? []) {
    const m = /^btn:([a-zA-Z0-9]+)$/.exec(r.on);
    if (m && !/\d$/.test(m[1])) out.push({ type: "button", id: m[1], label: words(m[1]) });
  }
  return out;
}

function words(id: string) {
  const s = id.replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const ICONS: [RegExp, string][] = [
  [/kick|shoot|strike/, "⚽"], [/magnet|grab|grip/, "🧲"], [/roar|dragon/, "🐉"], [/fire|flame|blaze/, "🔥"],
  [/storm|thunder|rain/, "⛈️"], [/siren|police|alarm/, "🚨"], [/fly|sleigh/, "🛷"], [/ho\b|hoho|santa/, "🎅"],
  [/drop|gift|present/, "🎁"], [/sparkle|twinkle|magic|spell|wand/, "✨"], [/launch|rocket|blast/, "🚀"],
  [/hello|wave|hi\b/, "👋"], [/open|gate|door/, "🚪"], [/light|lamp|lantern|glow|beacon/, "💡"], [/horn|honk|beep/, "📯"],
  [/bell|ring/, "🔔"], [/jump|hop/, "🦘"], [/spin|turn|twirl/, "🌀"], [/smoke|mist|fog/, "🌫️"], [/shake|quake|rumble/, "💥"],
  [/song|music|dance|party/, "🎵"], [/cannon|boom/, "💣"], [/treasure|coin|gold/, "🪙"], [/snow|ice|frost/, "❄️"],
];
export function iconFor(c: PlayControl): string {
  const t = `${c.id ?? ""} ${c.label ?? ""}`.toLowerCase();
  for (const [re, icon] of ICONS) if (re.test(t)) return icon;
  return "★";
}

const TEAM: Record<string, string> = { orange: "#eb5a12", cyan: "#2a9aec", blue: "#2a9aec", red: "#e2322b", green: "#2fb36b", yellow: "#ffc93c", purple: "#8b5cf6", pink: "#ec4899", white: "#fff6e9" };
const SPARE = ["#eb5a12", "#2a9aec", "#2fb36b", "#ffc93c"];
export function teamColor(team: string, i: number): string {
  return TEAM[team.toLowerCase()] ?? SPARE[i % SPARE.length];
}
