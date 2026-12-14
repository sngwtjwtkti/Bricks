import Link from "next/link";
import StatusPill from "@/components/status-pill";
import { getStore } from "@/lib/store";

export default async function AdminDesigns() {
  const store = getStore();
  const [designs, blocked] = await Promise.all([store.listDesigns({ limit: 60 }), store.listModeration(50)]);
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section>
        <h2 className="text-lg font-bold text-stone-900">Latest designs</h2>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {designs.map((d) => (
              <tr key={d.id} className="border-t border-stone-100">
                <td className="max-w-xs truncate py-2"><Link href={`/d/${d.id}`} className="text-orange-700">{d.title}</Link></td>
                <td><StatusPill status={d.status} /></td>
                <td>v{d.current_version}</td>
                <td>${Number(d.cost_usd).toFixed(3)}</td>
                <td className="text-stone-400">{d.owner_id ? "user" : "guest"} · {d.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2 className="text-lg font-bold text-stone-900">Blocked prompts</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {blocked.map((m) => (
            <li key={m.id} className="rounded-xl bg-white p-3">
              <p className="text-stone-400">{new Date(m.created_at).toLocaleString()} · {m.category}</p>
              <p className="text-stone-900">{m.prompt}</p>
              <p className="text-stone-500">{m.reason}</p>
            </li>
          ))}
          {blocked.length === 0 && <li className="text-stone-500">None yet.</li>}
        </ul>
      </section>
    </div>
  );
}
