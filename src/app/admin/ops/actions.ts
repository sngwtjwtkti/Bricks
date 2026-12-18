"use server";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth";
import { newKitIdentity } from "@/lib/kit";
import { getStore } from "@/lib/store";
import { createPo, getJob, getPo, saveBoard, saveJob, listPos, listStock, moveStock, saveParcel, setReorderAt, setStep, updatePo, type PoStatus } from "@/lib/production/db";
import { benchFirmware } from "@/lib/production/line";
import { brickDraft, coveredOrders, electronicsDrafts, lifeOf, poTotal, WAITING } from "@/lib/production/purchasing";

async function staff() {
  const v = await getViewer();
  if (!v.isAdmin) throw new Error("Staff only.");
  return v.email ?? v.userId ?? "staff";
}

/** Tick or untick one checklist step. Parts list and packing also move electronics stock. */
export async function toggleStep(form: FormData) {
  const by = await staff();
  const orderId = String(form.get("order"));
  const key = String(form.get("key"));
  const done = form.get("done") === "1";
  const order = await getStore().getOrder(orderId);
  if (!order) return;
  await setStep(orderId, key, done, by);
  const life = lifeOf(order);
  if (life && (key === "bom" || key === "pack")) {
    const sign = done ? 1 : -1;
    const moves = life.bom.map((l) => (key === "bom" ? { id: l.id, reserved: sign * l.qty } : { id: l.id, onHand: -sign * l.qty, reserved: -sign * l.qty }));
    await moveStock(moves, key === "bom" ? (done ? "reserved for order" : "reservation undone") : done ? "packed into order" : "packing undone", by, { orderId });
  }
  await getStore().addOrderEvent({ order_id: orderId, kind: "production", message: `${done ? "Done" : "Undone"}: ${String(form.get("label") ?? key)}`, actor: by });
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/ops");
}

/** Build draft supplier orders for paid orders that no draft covers yet. Sends nothing. */
export async function buildDrafts() {
  const by = await staff();
  const orders = (await getStore().listOrders({ status: WAITING, limit: 500 })).filter((o) => o.paid_at);
  const pos = await listPos();
  const bricksDone = coveredOrders(pos, "bricks");
  const elecDone = coveredOrders(pos, "electronics");
  const b = await brickDraft(orders.filter((o) => !bricksDone.has(o.id)));
  if (b) await createPo({ supplier: b.supplier, kind: "bricks", status: "draft", lines: b.lines, total_usd: poTotal(b.lines), order_ids: b.orderIds, note: "Upload the BrickLink XML to Webrick's parts matcher.", created_by: by });
  const stock = await listStock();
  for (const d of electronicsDrafts(orders.filter((o) => !elecDone.has(o.id)), stock)) {
    await createPo({ supplier: d.supplier, kind: "electronics", status: "draft", lines: d.lines, total_usd: poTotal(d.lines), order_ids: d.orderIds, note: null, created_by: by });
  }
  revalidatePath("/admin/ops/purchasing");
}

/** Move a draft along. "received" adds electronics to stock. Placing the order happens outside the app. */
export async function setPoStatus(form: FormData) {
  const by = await staff();
  const id = String(form.get("id"));
  const status = String(form.get("status")) as PoStatus;
  if (!["draft", "approved", "sent", "received", "cancelled"].includes(status)) return;
  const po = await getPo(id);
  if (!po || po.status === "received" || po.status === "cancelled") return;
  await updatePo(id, { status, note: String(form.get("note") ?? "") || po.note });
  if (status === "received" && po.kind === "electronics") {
    await moveStock(po.lines.map((l) => ({ id: l.sku, onHand: l.qty })), `received ${po.number}`, by, { poId: po.id });
  }
  revalidatePath("/admin/ops/purchasing");
  revalidatePath("/admin/ops/stock");
}

export async function adjustStock(form: FormData) {
  const by = await staff();
  const id = String(form.get("id"));
  const delta = Math.trunc(Number(form.get("delta") ?? 0));
  const reorder = form.get("reorder");
  if (delta) await moveStock([{ id, onHand: delta }], String(form.get("reason") || "stock count"), by);
  if (reorder !== null && reorder !== "") await setReorderAt(id, Math.trunc(Number(reorder)));
  revalidatePath("/admin/ops/stock");
}

export async function saveParcelForm(form: FormData) {
  await staff();
  const orderId = String(form.get("order"));
  const w = Number(form.get("weight_g"));
  await saveParcel({ order_id: orderId, weight_g: Number.isFinite(w) && w > 0 ? Math.round(w) : null, box: String(form.get("box") || "") || null, carrier: String(form.get("carrier") || "") || null, tracking: String(form.get("tracking") || "") || null });
  revalidatePath(`/admin/orders/${orderId}/label`);
}

/** Make the kit's identity (Wi-Fi name/password, radio key) once per order. Never replaced once made. */
export async function makeIdentity(form: FormData) {
  const by = await staff();
  const orderId = String(form.get("order"));
  const order = await getStore().getOrder(orderId);
  if (!order || (await getJob(orderId))?.identity) return;
  const fw = benchFirmware();
  await saveJob({ order_id: orderId, identity: newKitIdentity(order.number, fw), fw_sha: fw, created_by: by });
  await getStore().addOrderEvent({ order_id: orderId, kind: "production", message: "Kit identity made (Wi-Fi name and radio key)", actor: by });
  revalidatePath(`/admin/orders/${orderId}`);
}

/** One board flashed and tested: record its MAC and the result; a pass ticks its test step. */
export async function recordBoard(form: FormData) {
  const by = await staff();
  const orderId = String(form.get("order"));
  const index = Number(form.get("index"));
  const order = await getStore().getOrder(orderId);
  const node = order ? lifeOf(order)?.nodes[index] : null;
  if (!order || !node) return;
  const passed = form.get("result") === "pass";
  const mac = String(form.get("mac") ?? "").trim().toUpperCase().replace(/[^0-9A-F:]/g, "").slice(0, 17) || null;
  const job = await getJob(orderId);
  await saveBoard({ order_id: orderId, node_id: node.id, board_mac: mac, fw_sha: job?.fw_sha ?? benchFirmware(), test_passed: passed, tested_at: new Date().toISOString() });
  await setStep(orderId, `flash_${index}`, true, by);
  await setStep(orderId, `test_${index}`, passed, by, passed ? undefined : "failed bench test");
  await getStore().addOrderEvent({ order_id: orderId, kind: "production", message: `Board ${node.label} (${mac ?? "no MAC"}) ${passed ? "passed" : "FAILED"} the bench test`, actor: by });
  revalidatePath(`/admin/orders/${orderId}`);
}
