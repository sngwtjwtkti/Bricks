/**
 * Turn paid orders into draft supplier orders (POs). Drafts only: a person checks a draft, Dave
 * approves it, and someone places it by hand on the supplier's site. Nothing here contacts a supplier.
 *
 * Bricks: one draft per brick supplier with every part/colour of the waiting orders (download it as a
 * BrickLink XML to upload to Webrick). Orders going to the BuyMeBricks dropship API are left out.
 * Electronics: what the waiting orders need, minus free stock, plus the reorder level, per supplier.
 */
import { partsList } from "../engine/build";
import { ELEC, type ElecId } from "../life/catalog";
import type { LifePlan } from "../life/plan";
import { loadDesign } from "../designs";
import type { OrderRow } from "../store";
import { MODULE_COSTS } from "./sources";
import type { PoLine, PoRow, StockRow } from "./db";

/** Which cost column we buy at today (see sources.ts). Move to "carrier" when the carrier board lands. */
export const BUYING_STAGE: "v0" | "carrier" | "core" = "v0";
/** Rough compatible-brick price per piece for drafts (Gobricks resellers about $0.01; Webrick similar). Estimate. */
export const BRICK_USD_EACH = 0.03;
/** Spares added to every brick line (lost-part requests). */
export const BRICK_SPARES = 0.03;

export const WAITING: OrderRow["status"][] = ["in_review", "approved"];

export function lifeOf(o: OrderRow): LifePlan | null {
  return (o.life_cents ?? 0) > 0 ? ((o.life_plan as LifePlan | null) ?? null) : null;
}

/** Electronics each order needs, summed. */
export function electronicsNeed(orders: OrderRow[]) {
  const need = new Map<ElecId, number>();
  for (const o of orders) for (const l of lifeOf(o)?.bom ?? []) need.set(l.id, (need.get(l.id) ?? 0) + l.qty);
  return need;
}

/** Draft electronics POs: shortfall against free stock plus the reorder level, grouped by supplier. */
export function electronicsDrafts(orders: OrderRow[], stock: StockRow[]): { supplier: string; lines: PoLine[]; orderIds: string[] }[] {
  const need = electronicsNeed(orders);
  const by = new Map(stock.map((s) => [s.module_id, s]));
  const groups = new Map<string, PoLine[]>();
  for (const id of Object.keys(ELEC) as ElecId[]) {
    const s = by.get(id);
    const n = need.get(id) ?? 0;
    if (!n && !s?.on_hand) continue; // never stocked and not needed
    const after = (s?.on_hand ?? 0) - (s?.reserved ?? 0) - n; // free stock once these orders are packed
    const reorder = s?.reorder_at ?? 0;
    const want = after < reorder ? reorder - after : 0; // top back up to the reorder level
    if (want <= 0) continue;
    const c = MODULE_COSTS[id];
    const line: PoLine = { sku: id, name: ELEC[id].name, qty: want, unit_usd: c[BUYING_STAGE], note: `Search: ${ELEC[id].buy}` };
    groups.set(c.from, [...(groups.get(c.from) ?? []), line]);
  }
  const orderIds = orders.filter((o) => lifeOf(o)).map((o) => o.id);
  return [...groups.entries()].map(([supplier, lines]) => ({ supplier, lines, orderIds }));
}

/** Draft brick PO: every part/colour across the orders that are not on the dropship API. */
export async function brickDraft(orders: OrderRow[]): Promise<{ supplier: string; lines: PoLine[]; orderIds: string[] } | null> {
  const picked = orders.filter((o) => o.supplier !== "buymebricks");
  const lines = new Map<string, PoLine>();
  for (const o of picked) {
    const found = await loadDesign(o.design_id, o.version);
    if (!found?.version) continue;
    for (const p of partsList(found.version.model)) {
      const k = `${p.part}|${p.bricklinkColor}`;
      const cur = lines.get(k) ?? { sku: p.part, name: p.name, qty: 0, unit_usd: BRICK_USD_EACH, color: `${p.color} (BL ${p.bricklinkColor})` };
      cur.qty += p.qty;
      lines.set(k, cur);
    }
  }
  if (!lines.size) return null;
  const out = [...lines.values()].map((l) => ({ ...l, qty: Math.ceil(l.qty * (1 + BRICK_SPARES)) }));
  return { supplier: "webrick", lines: out, orderIds: picked.map((o) => o.id) };
}

export const poTotal = (lines: PoLine[]) => Math.round(lines.reduce((s, l) => s + l.qty * l.unit_usd, 0) * 100) / 100;

/** BrickLink XML wanted list (Webrick, BrickLink and Brick Owl all import it). */
export function poToBrickLinkXml(po: Pick<PoRow, "lines">) {
  const items = po.lines.map((l) => {
    const color = /BL (\d+)/.exec(l.color ?? "")?.[1] ?? "0";
    return `  <ITEM><ITEMTYPE>P</ITEMTYPE><ITEMID>${l.sku}</ITEMID><COLOR>${color}</COLOR><MINQTY>${l.qty}</MINQTY></ITEM>`;
  });
  return `<INVENTORY>\n${items.join("\n")}\n</INVENTORY>\n`;
}

export function poToCsv(po: Pick<PoRow, "lines" | "number" | "supplier">) {
  const esc = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [["po", "supplier", "sku", "name", "colour", "qty", "unit_usd", "line_usd", "note"].join(",")];
  for (const l of po.lines) rows.push([po.number, po.supplier, l.sku, l.name, l.color ?? "", l.qty, l.unit_usd.toFixed(3), (l.qty * l.unit_usd).toFixed(2), l.note ?? ""].map(esc).join(","));
  return rows.join("\n") + "\n";
}

/** Orders already covered by a live (not cancelled) PO of the same kind. */
export function coveredOrders(pos: PoRow[], kind: PoRow["kind"]) {
  return new Set(pos.filter((p) => p.kind === kind && p.status !== "cancelled").flatMap((p) => p.order_ids));
}
