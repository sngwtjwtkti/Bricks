/**
 * Bring to life, end to end without paid services: build scene designs, plan their electronics and
 * game, check the plan is consistent, and write the firmware set files.
 *   npx tsx scripts/life-smoke.mts [outDir]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { buildModel } from "../src/lib/engine/build";
import { sceneBlueprint } from "../src/lib/engine/scene-templates";
import { KNIGHTS_CASTLE, KNIGHTS_CASTLE_PROMPT, MAGIC_HOUSE, MAGIC_HOUSE_PROMPT, PIRATE_COVE, PIRATE_COVE_PROMPT } from "../src/lib/engine/showcase";
import { templateBlueprint } from "../src/lib/engine/templates";
import { firmwareHeader, planLife, type GameAction } from "../src/lib/life/plan";

const out = process.argv[2] ?? "/tmp/life-out";
mkdirSync(out, { recursive: true });

const cases = [
  [MAGIC_HOUSE_PROMPT, MAGIC_HOUSE],
  [PIRATE_COVE_PROMPT, PIRATE_COVE],
  [KNIGHTS_CASTLE_PROMPT, KNIGHTS_CASTLE],
  ["A soccer stadium with two teams of players", sceneBlueprint("A soccer stadium with two teams of players", "large") ?? templateBlueprint("soccer", "large")],
  ["Santa's Christmas village with houses, snowy pine trees and a sleigh", sceneBlueprint("Santa's Christmas village with houses, snowy pine trees and a sleigh", "large") ?? templateBlueprint("village", "large")],
  ["A dragon attacking a wizard tower", sceneBlueprint("A dragon attacking a wizard tower", "large") ?? templateBlueprint("dragon", "large")],
  ["a red fire truck", templateBlueprint("a red fire truck", "medium")],
] as const;

let fail = 0;
const assert = (ok: unknown, msg: string) => { if (!ok) { fail++; console.error("  FAIL", msg); } };

for (const [prompt, bp] of cases) {
  const m = buildModel(bp, "large");
  const plan = planLife(m, prompt);
  const ids = new Set(plan.nodes.map((n) => n.id));
  const ports = new Map<string, unknown>(plan.nodes.flatMap((n) => n.ports.map((p) => [`${n.id}.${p.name}`, p] as [string, unknown])));
  console.log(`${plan.theme.padEnd(9)} ${plan.mode.padEnd(5)} nodes ${String(plan.nodes.length).padStart(2)} ports ${String(ports.size).padStart(2)} rules ${String(plan.game.rules.length).padStart(2)} $${plan.electronicsUsd.toFixed(2).padStart(7)}  ${prompt.slice(0, 60)}`);
  assert(plan.nodes[0]?.id === "heart", "first node is the Heart");
  assert(ids.size === plan.nodes.length, "node ids are unique");
  for (const n of plan.nodes) {
    assert(n.id.length <= 11, `node id fits the radio name: ${n.id}`);
    assert(new Set(n.ports.map((p) => p.pin)).size === n.ports.length, `pins unique on ${n.id}`);
    assert(new Set(n.ports.map((p) => p.name)).size === n.ports.length, `port names unique on ${n.id}`);
    for (const p of n.ports) assert(p.name.length <= 9, `port name fits: ${n.id}.${p.name}`);
  }
  // every port a rule, loop or drive touches must exist
  const refs: string[] = [];
  const walk = (a: GameAction[]) => {
    for (const act of a) {
      if (!Array.isArray(act)) continue;
      if (["set", "toggle", "pulse", "fx"].includes(String(act[0]))) refs.push(String(act[1]));
      if (act[0] === "after" && Array.isArray(act[2])) walk(act[2] as GameAction[]);
    }
  };
  for (const r of plan.game.rules) {
    walk(r.do);
    if (r.on.startsWith("beam:")) refs.push(r.on.slice(5));
  }
  for (const l of plan.game.loops) refs.push(`${l.node}.${l.port}`);
  for (const d of plan.game.drive) refs.push(`${d.node}.${d.left}`, `${d.node}.${d.right}`);
  for (const r of refs) assert(ports.has(r), `game refers to a real port: ${r}`);
  for (const c of plan.game.controls.filter((c) => c.type === "button")) assert(plan.game.rules.some((r) => r.on === `btn:${c.id}`), `button ${c.id} has a rule`);
  const slug = prompt.replace(/[^a-z]+/gi, "-").toLowerCase().slice(0, 30);
  writeFileSync(`${out}/${slug}.json`, JSON.stringify(plan, null, 2));
  writeFileSync(`${out}/${slug}.h`, firmwareHeader(plan));
}
if (fail) {
  console.error(`${fail} check(s) failed`);
  process.exit(1);
}
console.log("all life checks passed ->", out);
