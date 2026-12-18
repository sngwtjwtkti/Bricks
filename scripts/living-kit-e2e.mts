/* eslint-disable @typescript-eslint/no-explicit-any -- test script reads loose JSON responses */
/**
 * The whole living kit, end to end, for free (no AI, no payment, no hardware):
 * prompt -> design -> Bring to life -> kit check -> price -> alive order (demo checkout, no Stripe)
 * -> paid -> staff approve -> packing list -> kit identity + firmware headers for every board
 * -> the kit's game played against a simulated Heart (when src/lib/play/sim.ts exports runE2E).
 *
 *   npm run e2e:kit -- "a soccer stadium with two strikers"     (files go to /tmp/wishbrick-e2e)
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createApiKey } from "../src/lib/apikeys";
import { handleRpc } from "../src/lib/mcp";
import { apiActor } from "../src/lib/api";
import { markPaid, staffAction } from "../src/lib/orders";
import { getStore } from "../src/lib/store";
import { partsList } from "../src/lib/engine/build";
import { sku } from "../src/lib/kit/index";
import { checkKit } from "../src/lib/kit/check";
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
if (life.nodes.length < 2) fail("nothing in this design came alive");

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
const simPath = new URL("../src/lib/play/sim.ts", import.meta.url);
if (!existsSync(simPath)) console.log("   skipped: the simulated Heart (src/lib/play/sim.ts) isn't on this branch yet");
else {
  const sim: any = await import(simPath.href);
  const run = sim.runE2E ?? sim.default?.runE2E;
  if (typeof run !== "function") console.log("   skipped: src/lib/play/sim.ts has no runE2E(plan) yet");
  else {
    const res = await run(plan);
    console.log(`   ${JSON.stringify(res).slice(0, 400)}`);
    if (res && res.ok === false) fail("simulated play failed");
  }
}
console.log("\nEND TO END: OK");
