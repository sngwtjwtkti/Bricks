import type { PartLine } from "../engine/build";
import type { OrderRow } from "../store";

export interface SupplierResult {
  supplierOrderId: string;
  status: string;
  note?: string;
}

export interface Supplier {
  id: "sandbox" | "buymebricks" | "manual";
  label: string;
  /** Whether it can be used right now (keys present etc.). */
  ready: () => boolean;
  place(order: OrderRow, parts: PartLine[]): Promise<SupplierResult>;
  status(order: OrderRow): Promise<{ status: string; trackingUrl?: string | null }>;
}
