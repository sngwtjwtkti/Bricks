/* eslint-disable @typescript-eslint/no-explicit-any -- test script reads loose JSON responses */
/**
 * The whole living kit, end to end, for free (no AI, no payment, no hardware):
 * prompt -> design -> Bring to life -> kit check -> price -> alive order (demo checkout, no Stripe)
 * -> paid -> staff approve -> packing list -> kit identity + firmware headers for every board
 * -> the kit's game played against the simulated Heart (src/lib/play/engine.ts, when present).
 *
 *   npm run e2e:kit -- "a soccer stadium with two strikers"     (files go to /tmp/wishbrick-e2e)
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createApiKey } from "../src/lib/apikeys";
import { handleRpc } from "../src/lib/mcp";
import { apiActor } from "../src/lib/api";
import { createBagCheckout, markPaid, staffAction } from "../src/lib/orders";
import { getStore } from "../src/lib/store";
import { partsList } from "../src/lib/engine/build";
import { sku } from "../src/lib/kit/index";
import { checkKit, isAlive } from "../src/lib/kit/check";
import { kitHeader, newKitIdentity, wifiQrText } from "../src/lib/kit/identity";
import { firmwareHeader, type LifePlan } from "../src/lib/life/plan";

const prompt = process.argv[2] || "a soccer stadium with two strikers and goals";
const OUT = process.env.E2E_OUT || "/tmp/wishbrick-e2e";
const step = (n: number, s: string) => console.log(`\n${n}. ${s}`);
const fail = (s: string): never => {
  console.error("FAIL:", s);
  process.exit(1);
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const { secret } = await createApiKey("22222222-2222-4222-8222-222222222222", "e2e");
const actor = await apiActor(new Request("http://x/api/mcp", { headers: { authorization: `Bearer ${secret}` } }), "e2e");
const call = async (name: string, args: object) => {
  const r = (await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, actor)) as any;
  if (r.result?.isError) fail(`${name}: ${JSON.stringify(r.result.content)}`);
  return r.result.structuredContent;
};

step(1, `Design from the prompt: "${prompt}"`);
const made = await call("design_model", { prompt, tier: "medium" });
let got: any;
for (let i = 0; i < 20; i++) {
  got = await call("get_design", { id: made.id });
  if (got.status === "ready" || got.status === "failed") break;
  await wait(500);
}
if (got.status !== "ready") fail(`design ended ${got.status}`);
console.log(`   ${got.pieceCount} pieces, engine ${got.engine}`);

step(2, "Bring to life");
const life: LifePlan & { addOnCents: number } = await call("bring_to_life", { id: made.id });
console.log(`   ${life.nodes.length} boards (${life.nodes.map((n) => n.id).join(", ")}), electronics $${life.electronicsUsd}, add-on $${life.addOnCents / 100}`);
if (!isAlive(life)) fail("nothing in this design came alive");

step(3, "Kit check (pins, ports, rules, controls)");
const problems = checkKit(life);
for (const p of problems) console.log(`   ${p.where}: ${p.problem}`);
if (problems.length) fail(`${problems.length} problems`);
console.log("   passed");

step(4, "Alive order up to the payment page (demo checkout, nothing charged)");
const ord = await call("order_kit", { designId: made.id, country: "US", alive: true });
const priced = (await getStore().getOrder(ord.id)) ?? fail("order not found");
console.log(`   ${ord.number}: kit $${priced.kit_cents / 100} + alive $${priced.life_cents / 100} + shipping $${priced.shipping_cents / 100} = $${priced.total_cents / 100}`);
if (priced.kit_cents + priced.life_cents + priced.shipping_cents !== priced.total_cents) fail("order total doesn't add up");
if (!ord.alive || ord.lifeCents !== life.addOnCents) fail("alive add-on missing or priced differently from Bring to life");

step(4.5, "Bag: the same design once alive and once plain, one payment (demo mode)");
const bagged = await createBagCheckout([{ designId: made.id, alive: true }, { designId: made.id, alive: false }], { country: "US", email: null }, actor as any);
const bagOrders = await Promise.all(bagged.orders.map((o: any) => getStore().getOrder(o.id)));
console.log(`   ${bagOrders.length} orders: ${bagOrders.map((o) => `${o?.number} alive $${(o?.life_cents ?? 0) / 100}`).join(", ")}`);
if (!bagOrders[0]?.life_cents || bagOrders[0].life_cents !== life.addOnCents || bagOrders[1]?.life_cents) fail("the bag lost or mispriced the alive add-on");

step(5, "Paid (simulated webhook) and staff approval");
const store = getStore();
const row = (await store.getOrder(ord.id)) ?? fail("order not found");
await markPaid(row, { actor: "e2e", email: null });
const approved = await staffAction(ord.id, "approve", "e2e@staff");
console.log(`   status ${approved?.status}`);
if (approved?.status !== "approved") fail("order did not reach approved");
const frozen = (await store.getOrder(ord.id)) ?? fail("order vanished");
const plan = frozen.life_plan as LifePlan;
if (!plan?.nodes?.length) fail("order lost its life plan");

step(6, "Packing list");
const version = (await store.getVersion(made.id, frozen.version)) ?? fail("version missing");
const bricks = partsList(version.model);
console.log(`   bricks: ${bricks.length} lines, ${bricks.reduce((n, l) => n + l.qty, 0)} pieces, e.g. ${sku.brick(bricks[0].part, bricks[0].ldrawColor)}`);
console.log(`   electronics: ${plan.bom.map((b) => `${b.qty}x ${sku.elec(b.id)}`).join(", ")}`);

step(7, "Flash files for every board");
const id = newKitIdentity(frozen.number, "e2e");
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/waku_kit.h`, kitHeader(id));
writeFileSync(`${OUT}/waku_generated.h`, firmwareHeader(plan));
writeFileSync(`${OUT}/pairing-card.txt`, `${plan.title}\nWi-Fi ${id.ssid}  password ${id.pass}\nQR: ${wifiQrText(id)}\nThen open http://192.168.4.1/\n`);
plan.nodes.forEach((n, i) => console.log(`   board ${i} ${n.id}: WAKU_ROLE=ROLE_GENERATED WAKU_NODE=${i}, ${n.ports.length} ports`));
console.log(`   files in ${OUT} (Wi-Fi ${id.ssid})`);

step(8, "Play the kit's game on a simulated Heart");
const simPath = new URL("../src/lib/play/engine.ts", import.meta.url);
if (!existsSync(simPath)) console.log("   skipped: the simulated Heart (src/lib/play/engine.ts) isn't on this branch yet");
else {
  const { SimHeart } = (await import(simPath.href)) as any;
  const nodes = plan.nodes.map((n) => ({ id: n.id, label: n.label, ports: n.ports.map((p) => ({ name: p.name, kind: p.kind, does: p.does })) }));
  const heart = new SimHeart({ kit: frozen.number, games: [{ id: "kit", label: plan.title, game: plan.game, nodes }] });
  const seen: any[] = [];
  let ports: any[] = [];
  heart.connect((m: any) => (m.t === "ports" ? (ports = m.list) : seen.push(m)));
  const snap = () => new Map(ports.map((p: any) => [`${p.node}.${p.port}`, `${p.value}|${p.fx}|${p.color}`]));
  // ports that sway on their own (loops) change all the time, so they don't count as a reaction
  const looping = new Set(plan.game.loops.map((l) => `${l.node}.${l.port}`));
  const changed = (a: Map<string, string>, b: Map<string, string>) => [...b].filter(([k, v]) => !looping.has(k) && a.get(k) !== v).map(([k]) => k);
  await wait(250);
  if (!seen.some((m) => m.t === "game")) fail("the simulated Heart never sent the game");
  const results: { what: string; moved: string[]; heard: number }[] = [];
  const act = async (what: string, run: () => void, ms = 260) => {
    await wait(600); // let the last pulse and sound finish, so it isn't counted twice
    const before = snap();
    const from = seen.length;
    run();
    await wait(ms);
    const heard = seen.slice(from).filter((m: any) => m.t === "sound" || m.t === "say" || m.t === "score").length;
    results.push({ what, moved: changed(before, snap()), heard });
  };
  await act("wake", () => heart.receive({ t: "wake" }));
  for (const c of plan.game.controls) if (c.type === "button" && c.id) await act(`button ${c.id}`, () => heart.receive({ t: "btn", id: c.id }));
  for (const e of heart.sensorEvents()) await act(e.label, () => heart.trigger(e.event));
  if (plan.game.drive.length) await act("joystick forward", () => heart.receive({ t: "joy", p: 0, x: 0, y: 100 }), 220);
  heart.disconnect();
  for (const r of results) console.log(`   ${r.what}: ${r.moved.length ? r.moved.join(", ") : "nothing moved or lit"}${r.heard ? `, ${r.heard} sound or line` : ""}`);
  const dead = results.filter((r) => r.what !== "wake" && !r.moved.length && !r.heard);
  if (!results[0].moved.length) fail("waking the kit changed nothing on the set");
  if (dead.length) fail(`these did nothing on the set: ${dead.map((r) => r.what).join(", ")}`);
  const sounds = seen.filter((m) => m.t === "sound").length;
  console.log(`   ${sounds} sounds and ${seen.filter((m) => m.t === "say").length} lines spoken on the phone`);
}
const playSim = new URL("../src/lib/play/sim.ts", import.meta.url);
if (existsSync(playSim)) {
  const { runE2E } = (await import(playSim.href)) as any;
  const res = await runE2E(plan);
  console.log(`   controller's own check: ${res.ok ? "passed" : "FAILED"}${res.problems.length ? ` (${res.problems.join("; ")})` : ""}`);
  if (!res.ok) fail("the controller's simulated play found problems");
}
console.log("\nEND TO END: OK");
