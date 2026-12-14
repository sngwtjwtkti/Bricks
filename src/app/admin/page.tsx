import Link from "next/link";
import StatusPill from "@/components/status-pill";
import { money } from "@/lib/pricing";
import { getStore, type OrderStatus } from "@/lib/store";

const VIEWS: Record<string, { label: string; status?: OrderStatus[] }> = {
  todo: { label: "Needs review", status: ["in_review", "on_hold"] },
  approved: { label: "Ready to send", status: ["approved"] },
  placed: { label: "With supplier", status: ["placed"] },
  shipped: { label: "Shipped", status: ["shipped", "delivered"] },
  all: { label: "All" },
};

export default async function AdminOrders({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const view = typeof sp.view === "string" && sp.view in VIEWS ? sp.view : "todo";
  const orders = await getStore().listOrders({ status: VIEWS[view].status, limit: 200 });
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([k, v]) => (
          <Link key={k} href={`/admin?view=${k}`} className={`rounded-full px-3 py-1 text-sm ${k === view ? "bg-stone-900 text-white" : "bg-white text-stone-700 border border-stone-200"}`}>{v.label}</Link>
        ))}
      </div>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-stone-500"><tr><th className="py-2">Order</th><th>Design</th><th>Pieces</th><th>Total</th><th>Country</th><th>Status</th><th>Paid</th></tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id} className="border-t border-stone-100">
              <td className="py-2"><Link href={`/admin/orders/${o.id}`} className="font-medium text-orange-700">{o.number}</Link></td>
              <td className="max-w-xs truncate">{o.title}</td>
              <td>{o.piece_count}</td>
              <td>{money(o.total_cents, o.currency)}</td>
              <td>{o.country}</td>
              <td><StatusPill status={o.status} /></td>
              <td className="text-stone-400">{o.paid_at ? new Date(o.paid_at).toLocaleString() : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {orders.length === 0 && <p className="mt-6 text-stone-500">Nothing here.</p>}
    </div>
  );
}
