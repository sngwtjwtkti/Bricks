import Link from "next/link";
import { StudType } from "@/components/brand";
import StatusPill from "@/components/status-pill";
import { IconPlus } from "@/components/icons";
import { getViewer } from "@/lib/auth";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";

export const metadata = { title: "Mine" };
export const dynamic = "force-dynamic";

/** "Mine" from the sketch: your designs and drafts, then your orders. Works for guests on this device too. */
export default async function MinePage({ searchParams }: PageProps<"/mine">) {
  const paid = (await searchParams).paid;
  const v = await getViewer();
  const who = v.userId ? { ownerId: v.userId } : v.guestId ? { guestId: v.guestId } : null;
  const store = getStore();
  const [designs, orders] = who
    ? await Promise.all([store.listDesigns({ ...who, limit: 48 }).catch(() => []), store.listOrders({ ...(v.userId ? { userId: v.userId } : { guestId: v.guestId! }), limit: 30 }).catch(() => [])])
    : [[], []];
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5">
      <StudType as="h1" text="Mine" size={5} color="night" />
      {paid && <p className="mt-3 rounded-2xl bg-mint-50 p-3 text-sm font-bold text-mint-700">Thanks! Your order is in. A person checks every kit before it ships.</p>}
      {!v.userId && (
        <p className="mt-3 text-[15px] font-semibold text-ink-600">
          Saved on this device. <Link href="/login?next=/mine" className="text-wish-700 underline">Sign in</Link> to keep them on every device.
        </p>
      )}

      <h2 className="mt-7 text-[24px] text-ink-900">Designs and drafts</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link href="/create" className="grid aspect-[4/3.6] place-items-center rounded-[1.5rem] border-2 border-dashed border-ink-900/20 bg-white/60 text-center hover:border-coral-500">
          <span>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-coral-500 text-white"><IconPlus size={24} /></span>
            <span className="mt-2 block font-display text-[16px] font-semibold text-ink-900">New design</span>
          </span>
        </Link>
        {designs.map((d) => (
          <Link key={d.id} href={`/d/${d.id}`} className="plate overflow-hidden transition hover:-translate-y-0.5">
            <div className="stage grid aspect-[4/3] place-items-center p-2">
              {d.status === "ready" ? <img src={`/api/designs/${d.id}/files/svg`} alt="" className="max-h-full max-w-full" loading="lazy" /> : <StatusPill status={d.status} />}
            </div>
            <p className="truncate px-3 pt-2 font-display text-[15px] font-semibold text-ink-900">{d.title}</p>
            <p className="px-3 pb-2.5 text-xs font-semibold text-ink-400">{new Date(d.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · v{d.current_version}</p>
          </Link>
        ))}
      </div>
      {designs.length === 0 && <p className="mt-3 text-sm font-semibold text-ink-500">Nothing yet. Describe something and it shows up here.</p>}

      {orders.some((o) => (o.life_cents ?? 0) > 0 && o.status !== "pending_payment") && (
        <Link href="/play" className="plate mt-8 flex items-center gap-3 p-4 transition hover:-translate-y-0.5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink-900 text-2xl">🎮</span>
          <span className="flex-1">
            <span className="block font-display text-[18px] font-bold text-ink-900">Play your living kits</span>
            <span className="block text-sm text-ink-600">Your phone is the controller.</span>
          </span>
        </Link>
      )}

      <h2 className="mt-10 text-[24px] text-ink-900">Orders</h2>
      {orders.length === 0 ? (
        <p className="mt-2 text-sm font-semibold text-ink-500">No orders yet. <Link href="/shop" className="text-wish-700 underline">Shop sets</Link></p>
      ) : (
        <ul className="mt-3 space-y-2">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="plate flex items-center gap-3 p-3 transition hover:-translate-y-0.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[16px] font-semibold text-ink-900">{o.title}</span>
                  <span className="text-xs font-semibold text-ink-500">{o.number} · {money(o.total_cents, o.currency)}</span>
                </span>
                <StatusPill status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
