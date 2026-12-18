"use server";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { createPo, getPo, listPos, listStock, moveStock, saveParcel, setReorderAt, setStep, updatePo, type PoStatus } from "@/lib/ops/db";
import { brickDraft, coveredOrders, electronicsDrafts, lifeOf, poTotal, WAITING } from "@/lib/ops/purchasing";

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
