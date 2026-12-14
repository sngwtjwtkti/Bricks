import Link from "next/link";
import { redirect } from "next/navigation";
import NewKeyForm from "@/components/new-key-form";
import StatusPill from "@/components/status-pill";
import { getViewer } from "@/lib/auth";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";
import { revokeKey } from "./actions";

export const metadata = { title: "My designs" };

export default async function AccountPage() {
  const v = await getViewer();
  if (!v.userId) redirect("/login?next=/account");
  const store = getStore();
  const [designs, orders, keys] = await Promise.all([store.listDesigns({ ownerId: v.userId, limit: 48 }), store.listOrders({ userId: v.userId, limit: 50 }), store.listApiKeys(v.userId)]);
  return (
    <div className="mx-auto w-full max-w-7xl space-y-12 px-4 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-stone-900">My designs</h1>
          <p className="text-stone-500">Signed in as {v.email}</p>
        </div>
        <form action="/auth/signout" method="post">
          <button className="rounded-full border border-stone-300 px-4 py-2 text-sm">Sign out</button>
        </form>
      </div>

      <section>
        {designs.length === 0 ? (
          <p className="text-stone-600">No designs yet. <Link href="/" className="text-orange-700 underline">Make your first one</Link>.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {designs.map((d) => (
              <Link key={d.id} href={`/d/${d.id}`} className="rounded-3xl border border-stone-200 bg-white p-3 hover:border-orange-400">
                <div className="flex h-36 items-center justify-center rounded-2xl bg-orange-50/50">
                  {d.status === "ready" ? <img src={`/api/designs/${d.id}/files/svg`} alt="" className="max-h-32 max-w-full" /> : <StatusPill status={d.status} />}
                </div>
                <p className="mt-2 truncate font-medium text-stone-900">{d.title}</p>
                <p className="text-xs text-stone-400">{new Date(d.created_at).toLocaleDateString()} · v{d.current_version}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-xl font-bold text-stone-900">Orders</h2>
        {orders.length === 0 ? (
          <p className="mt-2 text-stone-600">No orders yet.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-stone-100">
                  <td className="py-2"><Link href={`/orders/${o.id}`} className="font-medium text-orange-700">{o.number}</Link></td>
                  <td>{o.title}</td>
                  <td>{money(o.total_cents, o.currency)}</td>
                  <td><StatusPill status={o.status} /></td>
                  <td className="text-stone-400">{new Date(o.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="max-w-2xl">
        <h2 className="text-xl font-bold text-stone-900">API keys</h2>
        <p className="mt-1 text-sm text-stone-600">Use the <Link href="/developers" className="text-orange-700 underline">API or MCP server</Link> to design and order kits from your own app or AI assistant.</p>
        <div className="mt-4"><NewKeyForm /></div>
        <ul className="mt-4 divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between px-4 py-2 text-sm">
              <span>
                <span className="font-medium">{k.name}</span> <code className="text-stone-500">{k.prefix}…</code>
                <span className="block text-xs text-stone-400">{k.revoked_at ? "Revoked" : k.last_used_at ? `Last used ${new Date(k.last_used_at).toLocaleDateString()}` : "Never used"}</span>
              </span>
              {!k.revoked_at && (
                <form action={revokeKey}>
                  <input type="hidden" name="id" value={k.id} />
                  <button className="text-red-700">Revoke</button>
                </form>
              )}
            </li>
          ))}
          {keys.length === 0 && <li className="px-4 py-3 text-sm text-stone-500">No keys yet.</li>}
        </ul>
      </section>
    </div>
  );
}
