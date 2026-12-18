import Link from "next/link";
import StatusPill from "@/components/status-pill";
import { loadDesign } from "@/lib/designs";
import { bagPlan, checklistFor, STATIONS } from "@/lib/production/line";
import { listSteps } from "@/lib/production/db";
import { lifeOf } from "@/lib/production/purchasing";
import { getStore } from "@/lib/store";

export const metadata = { title: "Production line" };

/** Every paid order on its way to the box: which station it is at and what is left. */
export default async function ProductionBoard() {
  const orders = (await getStore().listOrders({ status: ["in_review", "approved", "placed", "on_hold"], limit: 200 })).filter((o) => o.paid_at);
  const steps = await listSteps(orders.map((o) => o.id));
  const rows = await Promise.all(
    orders.map(async (o) => {
      const found = await loadDesign(o.design_id, o.version);
      const bags = found?.version ? bagPlan(found.version.model).length : 1;
      const list = checklistFor({ pieces: o.piece_count, bags, life: lifeOf(o), country: o.country });
      const done = new Set(steps.filter((s) => s.order_id === o.id).map((s) => s.key));
      const next = list.find((s) => !done.has(s.key));
      return { o, total: list.length, done: list.filter((s) => done.has(s.key)).length, next, alive: !!lifeOf(o) };
    }),
  );
  const atStation = (id: string) => rows.filter((r) => r.next?.station === id).length;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
        {STATIONS.map((s) => (
          <div key={s.id} className="rounded-2xl bg-white p-3 text-center">
            <p className="text-2xl font-bold text-ink-900">{atStation(s.id)}</p>
            <p className="text-xs text-ink-500">{s.name}</p>
          </div>
        ))}
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-ink-500"><tr><th className="py-2">Order</th><th>Kit</th><th>Alive</th><th>Status</th><th>Done</th><th>Next step</th></tr></thead>
        <tbody>
          {rows.map(({ o, total, done, next, alive }) => (
            <tr key={o.id} className="border-t border-ink-100">
              <td className="py-2"><Link href={`/admin/orders/${o.id}#line`} className="font-medium text-wish-700">{o.number}</Link></td>
              <td className="max-w-xs truncate">{o.title} · {o.piece_count} pcs</td>
              <td>{alive ? "Yes" : "—"}</td>
              <td><StatusPill status={o.status} /></td>
              <td>{done}/{total}</td>
              <td>{next ? next.label : "Ready to mark shipped"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="text-ink-500">No paid orders on the line right now.</p>}
      <p className="text-xs text-ink-500">Each order&apos;s checklist is on its order page. Ticking &quot;Parts list frozen&quot; reserves its electronics; ticking &quot;Packed&quot; takes them out of stock.</p>
    </div>
  );
}
