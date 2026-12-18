import { buildDrafts, setPoStatus } from "../actions";
import { listPos } from "@/lib/production/db";
import { supplierName, SUPPLIERS_DIR } from "@/lib/production/sources";

export const metadata = { title: "Supplier orders" };

const NEXT: Record<string, { status: string; label: string }[]> = {
  draft: [{ status: "approved", label: "Approved by Dave" }, { status: "cancelled", label: "Cancel" }],
  approved: [{ status: "sent", label: "I placed it on their site" }, { status: "cancelled", label: "Cancel" }],
  sent: [{ status: "received", label: "Received (adds to stock)" }, { status: "cancelled", label: "Cancel" }],
};

export default async function Purchasing() {
  const pos = await listPos();
  return (
    <div className="space-y-6">
      <div className="plate flex flex-wrap items-center gap-4 p-4 text-sm">
        <p className="min-w-0 flex-1 text-ink-700">
          Drafts are built from paid orders that no draft covers yet: bricks for orders not on the dropship API, and electronics the orders need beyond free stock, topped up to each part&apos;s reorder level. Nothing is sent from here. A person places each order on the supplier&apos;s site after Dave approves it.
        </p>
        <form action={buildDrafts}><button className="btn-brick btn-blue px-4 py-2 text-sm">Build drafts from paid orders</button></form>
      </div>
      {pos.length === 0 && <p className="text-ink-500">No supplier orders yet.</p>}
      {pos.map((p) => {
        const sup = SUPPLIERS_DIR.find((s) => s.id === p.supplier);
        return (
          <section key={p.id} className="rounded-3xl bg-white p-5 text-sm">
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-lg font-bold text-ink-900">{p.number}</h2>
              <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs">{p.status}</span>
              <span className="text-ink-600">{supplierName(p.supplier)} · {p.kind} · {p.lines.length} lines · about ${Number(p.total_usd).toFixed(2)}</span>
              <span className="text-ink-400">{p.order_ids.length} orders · {new Date(p.created_at).toLocaleString()}</span>
            </div>
            {sup && <p className="mt-1 text-ink-500">How to order: {sup.how}</p>}
            {p.note && <p className="mt-1 text-ink-500">{p.note}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <a className="btn-ghost px-3 py-1" href={`/admin/ops/purchasing/${p.id}/file?f=csv`}>CSV</a>
              {p.kind === "bricks" && <a className="btn-ghost px-3 py-1" href={`/admin/ops/purchasing/${p.id}/file?f=xml`}>BrickLink XML</a>}
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer text-wish-700">Lines</summary>
              <table className="mt-2 w-full">
                <thead className="text-left text-ink-500"><tr><th>Part</th><th>Colour</th><th>Qty</th><th>Each</th></tr></thead>
                <tbody>
                  {p.lines.map((l, i) => (
                    <tr key={i} className="border-t border-ink-100"><td className="py-1">{l.name} <span className="text-ink-400">{l.sku}</span></td><td>{l.color ?? ""}</td><td>{l.qty}</td><td>${l.unit_usd.toFixed(3)}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
            {NEXT[p.status] && (
              <form action={setPoStatus} className="mt-3 flex flex-wrap gap-2">
                <input type="hidden" name="id" value={p.id} />
                <input name="note" placeholder="Supplier order number or note" className="field max-w-xs text-sm" />
                {NEXT[p.status].map((n) => (
                  <button key={n.status} name="status" value={n.status} className={n.status === "cancelled" ? "btn-ghost px-3 py-1" : "btn-brick btn-blue px-3 py-1"}>{n.label}</button>
                ))}
              </form>
            )}
          </section>
        );
      })}
    </div>
  );
}
