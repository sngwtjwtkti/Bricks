/**
 * BuyMeBricks dropship adapter.
 * ASSUMPTION: their partner API isn't public, so the endpoints below are placeholders shaped like a
 * typical dropship API (POST /orders with part lines and an address, GET /orders/{id}). Once the
 * partner application is approved, adjust the paths and fields to their documentation.
 */
import type { Supplier } from "./types";

const base = () => (process.env.BUYMEBRICKS_API_URL || "").replace(/\/$/, "");

export const buymebricks: Supplier = {
  id: "buymebricks",
  label: "BuyMeBricks (dropship partner API)",
  ready: () => !!(process.env.BUYMEBRICKS_API_URL && process.env.BUYMEBRICKS_API_KEY),
  async place(order, parts) {
    const res = await fetch(`${base()}/orders`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.BUYMEBRICKS_API_KEY}`, "content-type": "application/json", "idempotency-key": order.id },
      body: JSON.stringify({
        reference: order.number,
        sandbox: process.env.BUYMEBRICKS_SANDBOX !== "0",
        items: parts.map((p) => ({ design_id: p.part, bricklink_color_id: p.bricklinkColor, quantity: p.qty })),
        ship_to: order.shipping_address,
        packaging: { booklet_url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/api/designs/${order.design_id}/files/pdf?v=${order.version}` },
      }),
    });
    if (!res.ok) throw new Error(`BuyMeBricks answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { id?: string; status?: string };
    return { supplierOrderId: String(data.id ?? ""), status: data.status ?? "submitted" };
  },
  async status(order) {
    const res = await fetch(`${base()}/orders/${encodeURIComponent(order.supplier_order_id ?? "")}`, {
      headers: { authorization: `Bearer ${process.env.BUYMEBRICKS_API_KEY}` },
    });
    if (!res.ok) throw new Error(`BuyMeBricks answered ${res.status}`);
    const data = (await res.json()) as { status?: string; tracking_url?: string };
    return { status: data.status ?? "unknown", trackingUrl: data.tracking_url ?? null };
  },
};
