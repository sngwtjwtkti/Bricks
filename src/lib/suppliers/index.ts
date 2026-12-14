import { buymebricks } from "./buymebricks";
import { manual } from "./manual";
import { sandbox } from "./sandbox";
import type { Supplier } from "./types";

export const SUPPLIERS: Supplier[] = [buymebricks, manual, sandbox];

export function getSupplier(id?: string | null): Supplier {
  const want = id || process.env.SUPPLIER || (buymebricks.ready() ? "buymebricks" : "sandbox");
  return SUPPLIERS.find((s) => s.id === want) ?? sandbox;
}
export type { Supplier };
