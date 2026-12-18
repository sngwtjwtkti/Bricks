/* eslint-disable @typescript-eslint/no-explicit-any -- test script reads loose JSON responses */
import { createApiKey } from "../src/lib/apikeys";
import { handleRpc } from "../src/lib/mcp";
import { apiActor } from "../src/lib/api";
import { staffAction } from "../src/lib/orders";
import { getStore } from "../src/lib/store";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const { row, secret } = await createApiKey("11111111-1111-4111-8111-111111111111", "test");
const req = new Request("http://x/api/mcp", { headers: { authorization: `Bearer ${secret}` } });
const actor = await apiActor(req, "test");
console.log("key ok", row.prefix, actor.userId === row.user_id);
const call = (name: string, args: object) => handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, actor) as Promise<any>;
console.log("init", JSON.stringify((await handleRpc({ id: 0, method: "initialize", params: { protocolVersion: "2025-06-18" } }, actor) as any).result.serverInfo));
console.log("tools", ((await handleRpc({ id: 0, method: "tools/list" }, actor)) as any).result.tools.map((t: any) => t.name).join(","));
const made = (await call("design_model", { prompt: "a small yellow submarine", tier: "small" })).result.structuredContent;
await wait(2500);
const got = (await call("get_design", { id: made.id })).result.structuredContent;
console.log("design", got.status, got.pieceCount, Object.keys(got.files ?? {}).join(","));
console.log("parts", (await call("get_parts", { id: made.id })).result.structuredContent.parts.length);
const life = (await call("bring_to_life", { id: made.id })).result.structuredContent;
console.log("life", life.mode, "nodes", life.nodes.length, "electronics $" + life.electronicsUsd);
if (!life.nodes.length || life.nodes[0].id !== "heart") throw new Error("bring_to_life should start with the Heart");
console.log("quote", JSON.stringify((await call("quote_kit", { designId: made.id, country: "DE" })).result.structuredContent));
const ord = (await call("order_kit", { designId: made.id, country: "US" })).result.structuredContent;
console.log("order", ord.number, ord.status, ord.checkoutUrl);
const living = (await call("order_kit", { designId: made.id, country: "US", alive: true })).result.structuredContent;
console.log("living order", living.number, "alive", living.alive, "add-on", living.lifeCents, "addOnCents", life.addOnCents);
if (!living.alive || living.lifeCents !== life.addOnCents || living.totalCents !== ord.totalCents + living.lifeCents) throw new Error("alive add-on price is wrong");
const frozen = (await getStore().getOrder(living.id))!;
if (!(frozen.life_plan as any)?.nodes?.length) throw new Error("living order should keep its plan");
console.log("bad tool", JSON.stringify((await call("order_status", { id: "nope" })).result));
// staff flow
const store = getStore();
await store.updateOrder(ord.id, { status: "in_review", paid_at: new Date().toISOString() });
for (const [a, d] of [["approve", {}], ["send", { supplier: "sandbox" }], ["ship", { tracking: "https://track.example/1" }], ["deliver", {}]] as const) {
  const o = await staffAction(ord.id, a, "staff@test", d as any);
  console.log(a, "->", o?.status, o?.supplier_order_id ?? "");
}
try { await staffAction(ord.id, "approve", "s"); } catch (e: any) { console.log("guard:", e.message); }
console.log("events", (await store.listOrderEvents(ord.id)).map((e) => e.kind).join(","));
console.log("status via mcp", (await call("order_status", { id: ord.number })).result.structuredContent.status);
