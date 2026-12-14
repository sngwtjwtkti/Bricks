/** Sandbox supplier: pretends to pack and ship, for testing the whole order flow for free. */
import type { Supplier } from "./types";

export const sandbox: Supplier = {
  id: "sandbox",
  label: "Sandbox (test supplier, ships nothing)",
  ready: () => true,
  async place(order, parts) {
    const pieces = parts.reduce((n, p) => n + p.qty, 0);
    return { supplierOrderId: `SBX-${order.number}`, status: "accepted", note: `Sandbox accepted ${parts.length} part lines (${pieces} pieces).` };
  },
  async status(order) {
    const ageMin = (Date.now() - new Date(order.updated_at).getTime()) / 60000;
    return ageMin > 2 ? { status: "shipped", trackingUrl: `https://example.com/track/${order.number}` } : { status: "packing" };
  },
};
