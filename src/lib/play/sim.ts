/**
 * Plays a kit's whole game on the simulated Heart, with no boards and no phone: wake it, drive every
 * player, press every button, set off every sensor, and check that each one did something (a part
 * moved or lit up, a sound, a score, a line in the log). Used by scripts/living-kit-e2e.mts.
 */
import type { LifePlan } from "../life/plan";
import { SimHeart } from "./engine";
import { deckFor } from "./layout";
import type { FromHeart, PlayGame, PortView } from "./protocol";

export interface E2EResult {
  ok: boolean;
  woke: boolean;
  buttons: { id: string; did: string[] }[];
  sensors: { event: string; did: string[] }[];
  drivers: { player: number; moved: boolean }[];
  problems: string[];
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runE2E(plan: Pick<LifePlan, "game" | "nodes">): Promise<E2EResult> {
  const game = plan.game as PlayGame;
  const sim = new SimHeart({ kit: "e2e", games: [{ id: "kit", label: "kit", game, nodes: plan.nodes.map((n) => ({ id: n.id, ports: n.ports.map((p) => ({ name: p.name, kind: p.kind })) })) }] });
  let log: FromHeart[] = [];
  let ports: PortView[] = [];
  sim.connect((m) => { if (m.t === "ports") ports = m.list; else log.push(m); });
  await wait(120);
  // Parts that move on their own (loops) always change, so they don't count as a button's effect
  const looping = new Set(game.loops.map((l) => `${l.node}.${l.port}`));
  const snap = (all = false) => new Map(ports.filter((p) => all || !looping.has(`${p.node}.${p.port}`)).map((p) => [`${p.node}.${p.port}`, `${p.value}|${p.fx}|${p.color}|${p.text ?? ""}`]));
  const effects = async (act: () => void, ms = 260) => {
    await wait(600); // let the last pulse finish
    const before = snap();
    log = [];
    act();
    await wait(ms);
    const did: string[] = [];
    for (const [k, v] of snap()) if (before.get(k) !== v) did.push(`moved ${k}`);
    for (const m of log) {
      if (m.t === "sound") did.push(`sound ${m.n}`);
      else if (m.t === "say") did.push(`said "${m.m}"`);
      else if (m.t === "score") did.push(`score ${JSON.stringify(m.s)}`);
    }
    return did;
  };
  const problems: string[] = [];
  const wakeDid = await effects(() => sim.receive({ t: "wake" }));
  const woke = wakeDid.length > 0;
  if (!woke) problems.push("waking the set changed nothing");

  const drivers: E2EResult["drivers"] = [];
  for (const p of [...new Set(game.drive.map((d) => d.player))]) {
    const did = await effects(() => { for (let i = 0; i < 4; i++) setTimeout(() => sim.receive({ t: "joy", p, x: 0, y: 100 }), i * 50); }, 300);
    const moved = did.some((d) => d.startsWith("moved"));
    drivers.push({ player: p, moved });
    if (!moved) problems.push(`player ${p + 1}'s joystick drives nothing`);
    await wait(350); // let the wheels stop
  }

  const buttons: E2EResult["buttons"] = [];
  const ids = new Set<string>();
  for (const p of [0, 1]) { const d = deckFor(game, p); for (const b of [d.hero, ...d.buttons]) if (b?.id) ids.add(b.id); }
  for (const id of ids) {
    const did = await effects(() => sim.receive({ t: "btn", id, p: 0 }));
    buttons.push({ id, did });
    if (!did.length) problems.push(`button ${id} does nothing`);
  }

  const sensors: E2EResult["sensors"] = [];
  for (const s of sim.sensorEvents()) {
    const did = await effects(() => sim.trigger(s.event));
    sensors.push({ event: s.event, did });
    if (!did.length) problems.push(`${s.event} does nothing`);
  }
  sim.disconnect();
  return { ok: problems.length === 0, woke, buttons, sensors, drivers, problems };
}
