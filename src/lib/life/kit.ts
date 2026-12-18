/**
 * Fewest boards: things that stand still and sit within wire reach share one board, and the Heart
 * drives parts too. Every board stays inside what the WAKU firmware and the ESP32-S3 can do (pins,
 * PWM channels, LED channels, one screen, one MP3 player, the power bank's current). Anything that
 * drives away (a Roller player, a car) keeps its own board.
 *
 * Sharing renames ports that would clash ("windows" from two houses) and rewrites every reference
 * in the game, so the firmware set file and the game always agree.
 */
import { ELEC } from "./catalog";
import { LIMITS, PINS, PWM_KINDS, MM_PER_STUD, MM_PER_PLATE, portMa } from "./hardware";
import type { GameAction, LifeNode, LifePort, Pt, WakuGame } from "./plan";

const clamp = (s: string, n: number) => s.replace(/[^a-zA-Z0-9]/g, "").slice(0, n) || "part";

/** Wire length in cm from a board lying at `from` (floor of its bay) to a part at `to`, with 5 cm slack. */
export function wireCm(from: { x: number; y: number; z?: number }, to: Pt): number {
  return Math.round(((Math.abs(from.x - to.x) + Math.abs(from.y - to.y)) * MM_PER_STUD + Math.abs((from.z ?? 0) - to.z) * MM_PER_PLATE) / 10 + 5);
}

/** Give out pins: the screen takes D4/D5, touch pads avoid D4/D5, everything else takes what's left. */
export function assignPins(ports: LifePort[]): Map<LifePort, string> | null {
  const out = new Map<LifePort, string>();
  const used = new Set<string>();
  const order = [...ports].sort((a, b) => rank(a) - rank(b));
  for (const p of order) {
    let pin: string | undefined;
    if (p.kind === "display") {
      if (used.has("D4") || used.has("D5")) return null;
      pin = "D4";
      used.add("D5");
    } else pin = PINS.find((x) => !used.has(x) && !(p.kind === "touch" && (x === "D4" || x === "D5")));
    if (!pin) return null;
    used.add(pin);
    out.set(p, pin);
  }
  return out;
}
const rank = (p: LifePort) => (p.kind === "display" ? 0 : p.kind === "touch" ? 1 : 2);

export function boardMa(n: Pick<LifeNode, "kind" | "ports">): number {
  return (n.kind === "heart" ? 150 : ELEC.board.mA) + n.ports.reduce((s, p) => s + portMa(p.kind, p.part, p.count, ELEC[p.part].mA || 20), 0);
}

/** Why `ports` can't all live on one board, or null when they can. */
export function overLimits(kind: LifeNode["kind"], ports: LifePort[]): string | null {
  if (ports.length > LIMITS.ports) return `more than ${LIMITS.ports} parts`;
  if (ports.filter((p) => PWM_KINDS.includes(p.kind)).length > LIMITS.pwm) return `more than ${LIMITS.pwm} motors, servos and dimmable lights`;
  if (ports.filter((p) => p.kind === "leds").length > LIMITS.strips) return `more than ${LIMITS.strips} LED strips`;
  if (ports.filter((p) => p.kind === "display").length > LIMITS.displays) return "two screens";
  if (ports.filter((p) => p.kind === "sound").length > LIMITS.sound) return "two speakers";
  if (boardMa({ kind, ports }) > LIMITS.mA) return "more current than one 2 A supply";
  if (!assignPins(ports)) return "not enough pins of the right kind";
  return null;
}

/** Rewrite every "node.port" the game mentions. */
function rewriteGame(game: WakuGame, map: Map<string, string>) {
  const fix = (r: string) => map.get(r) ?? r;
  const walk = (list: GameAction[]): GameAction[] =>
    list.map((a) => {
      if (!Array.isArray(a)) return a;
      if (a[0] === "after" && Array.isArray(a[2])) return ["after", a[1], walk(a[2] as GameAction[])];
      if (["set", "toggle", "pulse", "fx", "play", "text"].includes(String(a[0])) && typeof a[1] === "string") return [a[0], fix(a[1]), ...a.slice(2)];
      return a;
    });
  for (const r of game.rules) {
    const m = /^(beam|touch|button|sensor):(.+)$/.exec(r.on);
    if (m) r.on = `${m[1]}:${fix(m[2])}`;
    r.do = walk(r.do);
  }
  for (const l of game.loops) {
    const to = fix(`${l.node}.${l.port}`).split(".");
    l.node = to[0];
    l.port = to[1];
  }
  for (const d of game.drive) {
    const L = fix(`${d.node}.${d.left}`).split("."), R = fix(`${d.node}.${d.right}`).split(".");
    d.node = L[0];
    d.left = L[1];
    d.right = R[1];
  }
}

/**
 * Share boards. Takes the planner's one-board-per-thing nodes (the Heart first) and the game; returns
 * fewer nodes and rewrites the game to match.
 */
export function consolidate(nodes: LifeNode[], game: WakuGame, budget = 3): { nodes: LifeNode[]; notes: string[] } {
  // first with one servo extension of reach; if that leaves too many boards, two extensions (75 cm)
  const first = shareBoards(nodes, game, LIMITS.reachCm, true);
  if (first.boards <= budget) return shareBoards(nodes, game, LIMITS.reachCm);
  const second = shareBoards(nodes, game, LIMITS.reachCm + 30);
  if (second.boards < first.boards) second.notes.push("Some parts sit up to 75 cm of wire from their board (two servo extensions) so the set needs fewer boards.");
  return second;
}

function shareBoards(nodes: LifeNode[], game: WakuGame, reach: number, dryRun = false): { nodes: LifeNode[]; notes: string[]; boards: number } {
  const notes: string[] = [];
  if (!nodes.length) return { nodes, notes, boards: 0 };
  const boards: LifeNode[] = [];
  const refMap = new Map<string, string>();
  const merged: string[] = [];
  for (const n of nodes) {
    const host = { ...n, hosts: [n.label], ports: n.ports.map((p) => ({ ...p, host: p.host ?? n.label })) };
    if (n.kind === "roller" || n.kind === "heart") {
      boards.push(host);
      continue;
    }
    // the nearest board that can take every part of this one, within wire reach
    const fits = boards
      .filter((b) => b.kind !== "roller")
      .map((b) => ({ b, far: Math.max(...host.ports.map((p) => wireCm(b.at, p.at ?? { ...host.at, z: 0 }))) }))
      .filter(({ b, far }) => far <= reach && !overLimits(b.kind, [...b.ports, ...host.ports]))
      .sort((a, b) => a.far - b.far);
    const into = fits[0]?.b;
    if (!into) {
      boards.push(host);
      continue;
    }
    const prefix = clamp(n.id.replace(/[0-9]+/g, "").slice(0, 1) + (n.id.match(/[0-9]+/)?.[0] ?? ""), 3).toLowerCase();
    for (const p of host.ports) {
      let name = p.name;
      for (let k = 2; into.ports.some((q) => q.name === name); k++) name = k === 2 ? clamp(prefix + p.name, 9) : clamp(prefix + p.name, 8) + k;
      refMap.set(`${n.id}.${p.name}`, `${into.id}.${name}`);
      into.ports.push({ ...p, name });
    }
    into.hosts = [...(into.hosts ?? [into.label]), n.label];
    merged.push(`${n.label} → ${into.id === "heart" ? "the Heart" : into.label}`);
  }
  if (dryRun) return { nodes: boards, notes, boards: boards.length };
  // pins again, now that boards hold more parts
  for (const b of boards) {
    const pins = assignPins(b.ports);
    if (pins) b.ports = b.ports.map((p) => ({ ...p, pin: pins.get(p)! }));
    if (b.hosts && b.hosts.length > 1) b.label = b.kind === "heart" ? `Heart (${b.hosts.slice(1).join(", ")})` : b.hosts.join(" + ");
  }
  if (refMap.size) rewriteGame(game, refMap);
  if (merged.length) {
    const saved = merged.length * (ELEC.board.usd + ELEC.power_bank.usd + ELEC.breadboard.usd + ELEC.usb_cable.usd);
    notes.push(`${nodes.length} working parts share ${boards.length} board${boards.length === 1 ? "" : "s"} (saves about $${Math.round(saved)} in boards and batteries): ${merged.join("; ")}.`);
  }
  return { nodes: boards, notes, boards: boards.length };
}
