import { adjustStock } from "../actions";
import { ELEC, type ElecId } from "@/lib/life/catalog";
import { listStock } from "@/lib/production/db";
import { MODULE_COSTS, supplierName } from "@/lib/production/sources";

export const metadata = { title: "Electronics stock" };

export default async function Stock() {
  const stock = await listStock();
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-600">On hand is what is on the shelf. Reserved is held for paid orders whose parts list is frozen. Free = on hand minus reserved. Count the shelf, then enter the difference (+ or -).</p>
      <table className="w-full text-sm">
        <thead className="text-left text-ink-500"><tr><th className="py-2">Part</th><th>From</th><th>On hand</th><th>Reserved</th><th>Free</th><th>Reorder at</th><th>Adjust</th></tr></thead>
        <tbody>
          {stock.map((s) => {
            const e = ELEC[s.module_id as ElecId];
            const free = s.on_hand - s.reserved;
            return (
              <tr key={s.module_id} className={`border-t border-ink-100 ${free < s.reorder_at && (s.on_hand || s.reserved) ? "bg-sun-50" : ""}`}>
                <td className="py-1.5">{e?.name ?? s.module_id}</td>
                <td className="text-ink-500">{supplierName(MODULE_COSTS[s.module_id as ElecId]?.from ?? "")}</td>
                <td>{s.on_hand}</td>
                <td>{s.reserved}</td>
                <td className={free < 0 ? "font-bold text-coral-700" : ""}>{free}</td>
                <td>{s.reorder_at}</td>
                <td>
                  <form action={adjustStock} className="flex gap-1">
                    <input type="hidden" name="id" value={s.module_id} />
                    <input name="delta" type="number" placeholder="+/-" className="field w-20 py-1 text-sm" />
                    <input name="reorder" type="number" placeholder="reorder" className="field w-24 py-1 text-sm" />
                    <button className="btn-ghost px-2 py-1">Save</button>
                  </form>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
