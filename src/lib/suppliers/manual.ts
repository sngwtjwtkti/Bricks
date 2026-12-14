/**
 * Manual fulfilment (backup, e.g. Webrick or a BrickLink store): staff download the parts list
 * (CSV or BrickLink XML) from the order page, buy the parts, pack and ship, then enter tracking.
 */
import type { Supplier } from "./types";

export const manual: Supplier = {
  id: "manual",
  label: "Manual (staff buy parts and pack by hand)",
  ready: () => true,
  async place(order) {
    return { supplierOrderId: `MAN-${order.number}`, status: "to_buy", note: "Download the parts list and buy the parts by hand." };
  },
  async status(order) {
    return { status: order.supplier_status ?? "to_buy", trackingUrl: order.tracking_url };
  },
};
