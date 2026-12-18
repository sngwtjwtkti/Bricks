/**
 * Checks a living kit's plan against everything the boards and the controller can actually run
 * (the contract's section 2 limits). Used by checkout and the production bench before flashing, and
 * by the end-to-end check. Pure, free, no network.
 */
import type { GameAction, LifePlan } from "../life/plan";
import { SOUND_TRACKS } from "../life/catalog";

export const KIT_LIMITS = { nodes: 12, portsPerNode: 10, ledsPerStrip: 30, nodeId: 11, portName: 9 } as const;
const PINS = new Set(["D0", "D1", "D2", "D3", "D4", "D5", "D8", "D9", "D10"]);
const FX = new Set(["off", "solid", "flash", "sweep", "rainbow", "breathe"]);
const EVENT = /^(wake|btn:[A-Za-z0-9_]+|(beam|touch|button|sensor):[A-Za-z0-9]+\.[A-Za-z0-9]+)$/;

/**
 * Is there anything in this plan that moves, lights up or senses? A Heart that only has its speaker is
 * not a living kit. Since the Heart can drive its own parts, one board can be enough.
 */
export function isAlive(plan: Pick<LifePlan, "nodes">): boolean {
  return plan.nodes.some((n) => n.kind !== "heart" || n.ports.some((p) => p.kind !== "sound"));
}

export interface KitProblem {
  where: string;
  problem: string;
}

export function checkKit(plan: LifePlan): KitProblem[] {
  const out: KitProblem[] = [];
  const bad = (where: string, problem: string) => out.push({ where, problem });
  const ports = new Map<string, { kind: string }>();

  if (!plan.nodes.length || plan.nodes[0].kind !== "heart" || plan.nodes[0].id !== "heart") bad("nodes", "the first board must be the Heart, id \"heart\"");
  if (plan.nodes.filter((n) => n.kind === "heart").length > 1) bad("nodes", "more than one Heart");
  if (plan.nodes.length > KIT_LIMITS.nodes) bad("nodes", `${plan.nodes.length} boards, the Heart handles ${KIT_LIMITS.nodes}`);
  const ids = new Set<string>();
  for (const n of plan.nodes) {
    if (!/^[A-Za-z0-9]+$/.test(n.id) || n.id.length > KIT_LIMITS.nodeId) bad(n.id, `board id must be 1-${KIT_LIMITS.nodeId} letters or digits`);
    if (ids.has(n.id)) bad(n.id, "two boards share this id");
    ids.add(n.id);
    if (n.ports.length > KIT_LIMITS.portsPerNode) bad(n.id, `${n.ports.length} ports, a board takes ${KIT_LIMITS.portsPerNode}`);
    const pins = new Set<string>();
    const names = new Set<string>();
    for (const p of n.ports) {
      const w = `${n.id}.${p.name}`;
      if (!/^[A-Za-z0-9]+$/.test(p.name) || p.name.length > KIT_LIMITS.portName) bad(w, `port name must be 1-${KIT_LIMITS.portName} letters or digits`);
      if (names.has(p.name)) bad(w, "two ports share this name");
      names.add(p.name);
      if (!PINS.has(p.pin)) bad(w, `pin ${p.pin} is not usable (D0-D5, D8-D10)`);
      const used = p.kind === "display" ? ["D4", "D5"] : [p.pin];
      for (const pin of used) {
        if (pins.has(pin)) bad(w, `pin ${pin} is used twice`);
        pins.add(pin);
      }
      if (p.kind === "leds" && (p.count ?? 0) > KIT_LIMITS.ledsPerStrip) bad(w, `${p.count} LEDs, a strip takes ${KIT_LIMITS.ledsPerStrip}`);
      ports.set(w, { kind: p.kind });
    }
  }

  const g = plan.game;
  const target = (where: string, t: unknown, kinds?: string[]) => {
    const p = typeof t === "string" ? ports.get(t) : undefined;
    if (!p) bad(where, `points at ${String(t)}, which no board has`);
    else if (kinds && !kinds.includes(p.kind)) bad(where, `${String(t)} is a ${p.kind}, not ${kinds.join(" or ")}`);
  };
  const actions = (where: string, list: GameAction[]) => {
    for (const a of list) {
      const [verb, t] = a;
      if (verb === "set" || verb === "toggle" || verb === "pulse") target(`${where} ${verb}`, t);
      else if (verb === "fx") {
        target(`${where} fx`, t, ["leds"]);
        if (!FX.has(String(a[2]))) bad(`${where} fx`, `unknown light effect ${String(a[2])}`);
      } else if (verb === "sound") {
        if (!(String(t) in SOUND_TRACKS)) bad(`${where} sound`, `unknown sound ${String(t)}`);
      } else if (verb === "play") target(`${where} play`, t, ["sound"]);
      else if (verb === "text") target(`${where} text`, t, ["display"]);
      else if (verb === "after") actions(`${where} after`, (a[2] ?? []) as GameAction[]);
      else if (verb !== "say" && verb !== "score") bad(where, `unknown action ${String(verb)}`);
    }
  };
  const ruleEvents = new Set<string>();
  for (const r of g.rules) {
    if (!EVENT.test(r.on)) bad(`rule ${r.on}`, "unknown event");
    ruleEvents.add(r.on);
    const m = /^(beam|touch|button|sensor):(.+)$/.exec(r.on);
    if (m) target(`rule ${r.on}`, m[2]);
    actions(`rule ${r.on}`, r.do);
  }
  if (!ruleEvents.has("wake")) bad("game", "no wake rule: nothing happens when the kit wakes up");
  for (const c of g.controls) if (c.type === "button" && c.id && !ruleEvents.has(`btn:${c.id}`)) bad(`button ${c.id}`, "has no rule, pressing it does nothing");
  // sliders (controller protocol: {t:"val"}) set one port directly
  for (const c of g.controls as { type: string; id?: string; target?: string }[]) if (c.type === "slider") target(`slider ${c.id ?? "?"}`, c.target, ["servo", "motor", "light"]);
  for (const d of g.drive) {
    target(`drive ${d.node}`, `${d.node}.${d.left}`, ["motor"]);
    target(`drive ${d.node}`, `${d.node}.${d.right}`, ["motor"]);
  }
  for (const l of g.loops) target(`loop ${l.node}.${l.port}`, `${l.node}.${l.port}`, ["servo", "motor"]);
  if (g.drive.length && !g.controls.some((c) => c.type === "joystick")) bad("game", "something drives but there is no joystick");
  return out;
}
