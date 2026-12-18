import Link from "next/link";
import { StudType } from "@/components/brand";
import { getViewer } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { BUILT_IN_KITS } from "@/lib/play/games";

export const metadata = { title: "Play" };
export const dynamic = "force-dynamic";

/** Play: every living kit you have, plus the two demo sets, each one opens its phone controller. */
export default async function PlayPage() {
  const v = await getViewer();
  const store = getStore();
  const orders = v.userId || v.guestId ? await store.listOrders({ ...(v.userId ? { userId: v.userId } : { guestId: v.guestId! }), limit: 30 }).catch(() => []) : [];
  const alive = orders.filter((o) => (o.life_cents ?? 0) > 0 && o.status !== "pending_payment" && o.status !== "cancelled" && o.status !== "refunded");
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-5">
      <StudType as="h1" text="Play" size={5} color="night" />
      <p className="mt-2 text-[15px] font-semibold text-ink-600">Your phone is the controller. Try any set here first; when your kit arrives, the same controls drive the real thing.</p>

      <h2 className="mt-7 text-[22px] text-ink-900">Your living kits</h2>
      {alive.length === 0 ? (
        <p className="mt-2 text-sm font-semibold text-ink-500">
          None yet. Order any design with <b>Make it alive</b> and it shows up here. Any design can be tried from its page too.
        </p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {alive.map((o) => (
            <li key={o.id}>
              <Link href={`/play/o-${o.id}`} className="plate flex items-center gap-3 p-3 transition hover:-translate-y-0.5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink-900 text-2xl">🎮</span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-[17px] font-semibold text-ink-900">{o.title}</span>
                  <span className="block text-xs font-semibold text-ink-500">Order {o.number}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-9 text-[22px] text-ink-900">Try a demo set</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {BUILT_IN_KITS.map((k) => (
          <li key={k.id}>
            <Link href={`/play/${k.id}`} className="plate block p-4 transition hover:-translate-y-0.5">
              <span className="block font-display text-[18px] font-semibold text-ink-900">{k.title}</span>
              <span className="mt-1 block text-sm text-ink-600">{k.blurb}</span>
              <span className="btn-brick btn-blue mt-3 inline-block px-4 py-2 text-sm">Play it</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
