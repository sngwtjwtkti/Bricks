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
import { kitGuide } from "../src/lib/life/guide";
import { photoPrompt, type PhotoHints } from "../src/lib/life/intent";
import { checkKit } from "../src/lib/kit/check";

const dogPhoto: PhotoHints = { labels: [{ name: "golden retriever", score: 0.82 }, { name: "Labrador retriever", score: 0.09 }], colors: ["tan", "white"], source: "device" };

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
  // the engine thread's 10 (Dec 18): every one must come out alive, within the board budget
  ...["A soccer stadium for two players", "A fire-breathing dragon that flaps its wings and roars", "Santa's Christmas village with snow and a sleigh", "A red race car I can drive with my phone", photoPrompt("", dogPhoto), "A haunted house with a door that opens and spooky lights", "A pirate ship that rocks on the waves and fires its cannon", "A lighthouse with a rotating beacon", "A robot that turns its head and waves", "A rocket on a launch pad that launches with smoke", "a red monster truck", "eiffel tower", "birthday cake"].map((p) => [p, templateBlueprint(p, "large")] as const),
] as const;

let fail = 0;
const assert = (ok: unknown, msg: string) => { if (!ok) { fail++; console.error("  FAIL", msg); } };

for (const [prompt, bp] of cases) {
  const m = buildModel(bp, "large");
  const plan = planLife(m, prompt, prompt.includes("golden retriever") ? { photo: dogPhoto } : {});
  for (const k of checkKit(plan)) assert(false, `checkKit ${k.where}: ${k.problem}`);
  for (const p of plan.checks?.problems ?? []) assert(false, `plan check: ${p}`);
  assert(plan.nodes.length <= 3, `board budget (Heart + 2): ${plan.nodes.length} boards`);
  assert(plan.nodes.length > 1 || plan.nodes[0].ports.length > 1, "something on it is alive");
  for (const a of plan.abilities ?? []) if (a.asked) assert(a.ports.length > 0, `asked ability fitted: ${a.id}`);
  const ids = new Set(plan.nodes.map((n) => n.id));
  const ports = new Map<string, unknown>(plan.nodes.flatMap((n) => n.ports.map((p) => [`${n.id}.${p.name}`, p] as [string, unknown])));
  console.log(`${plan.theme.padEnd(9)} ${plan.mode.padEnd(5)} boards ${plan.boardsBefore}->${plan.nodes.length} nodes ${String(plan.nodes.length).padStart(2)} ports ${String(ports.size).padStart(2)} rules ${String(plan.game.rules.length).padStart(2)} $${plan.electronicsUsd.toFixed(2).padStart(7)}  ${prompt.slice(0, 60)}`);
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
  writeFileSync(`${out}/${slug}.guide.md`, kitGuide(plan, prompt));
}
if (fail) {
  console.error(`${fail} check(s) failed`);
  process.exit(1);
}
console.log("all life checks passed ->", out);
