import Link from "next/link";
import { notFound } from "next/navigation";
import AutoRefresh from "@/components/auto-refresh";
import StatusPill from "@/components/status-pill";
import { getViewer } from "@/lib/auth";
import { canSeeOrder } from "@/lib/orders";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";

export const metadata = { title: "Your order" };

const STEPS = [
  ["in_review", "We check the design"],
  ["approved", "Approved"],
  ["placed", "Being packed"],
  ["shipped", "Shipped"],
  ["delivered", "Delivered"],
] as const;

export default async function OrderPage({ params, searchParams }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const store = getStore();
  const [order, viewer] = await Promise.all([store.getOrder(id), getViewer()]);
  if (!order || !canSeeOrder(order, viewer)) notFound();
  const events = await store.listOrderEvents(order.id);
  const reached = STEPS.findIndex(([s]) => s === order.status);
  const paidNote = sp.paid && order.status === "pending_payment";
  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10">
      <div>
        <p className="text-sm text-ink-500">Order {order.number}</p>
        <h1 className="text-3xl font-semibold text-ink-900">{order.title}</h1>
        <div className="mt-2 flex items-center gap-3"><StatusPill status={order.status} /><Link href={`/d/${order.design_id}?v=${order.version}`} className="text-sm text-wish-700 underline">See the design (version {order.version})</Link></div>
      </div>
      <AutoRefresh active={!!paidNote} />
      {(order.life_cents ?? 0) > 0 && order.status !== "pending_payment" && (
        <Link href={`/play/o-${order.id}`} className="plate flex items-center gap-3 p-4 transition hover:-translate-y-0.5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink-900 text-2xl">🎮</span>
          <span className="flex-1">
            <span className="block font-display text-[18px] font-bold text-ink-900">Play your kit</span>
            <span className="block text-sm text-ink-600">Try the controls now; when the box arrives, the same page connects your phone to the set.</span>
          </span>
        </Link>
      )}
      {paidNote && <p className="rounded-2xl bg-sun-50 p-4 text-ink-900">Thanks! We're confirming your payment. This page updates in a few seconds.</p>}
      {reached >= 0 && (
        <ol className="grid grid-cols-5 gap-2 text-center text-xs">
          {STEPS.map(([s, label], i) => (
            <li key={s} className={`rounded-xl px-1 py-2 ${i <= reached ? "bg-wish-500 text-white" : "bg-ink-100 text-ink-500"}`}>{label}</li>
          ))}
        </ol>
      )}
      <div className="grid gap-4 plate p-6 sm:grid-cols-2">
        <div className="space-y-1 text-sm">
          <p>{order.title.endsWith("custom figure") ? "Custom printed figure" : `${order.piece_count} pieces · ${order.tier} kit`}</p>
          <p>{order.title.endsWith("custom figure") ? "Figure" : "Kit"} {money(order.kit_cents, order.currency)}{order.life_cents ? ` · Make it alive ${money(order.life_cents, order.currency)}` : ""} · Shipping {money(order.shipping_cents, order.currency)}{order.tax_cents ? ` · Tax ${money(order.tax_cents, order.currency)}` : ""}</p>
          <p className="font-semibold">Total {money(order.total_cents, order.currency)}</p>
        </div>
        <div className="text-sm text-ink-600">
          {order.shipping_address ? (
            <>
              <p className="font-medium text-ink-900">Ships to</p>
              <p>{order.shipping_address.name}</p>
              <p>{[order.shipping_address.line1, order.shipping_address.line2].filter(Boolean).join(", ")}</p>
              <p>{[order.shipping_address.city, order.shipping_address.postal_code, order.shipping_address.country].filter(Boolean).join(", ")}</p>
            </>
          ) : (
            <p>Shipping to {order.country}</p>
          )}
          {order.tracking_url && <a href={order.tracking_url} className="mt-2 inline-block text-wish-700 underline" rel="noreferrer" target="_blank">Track the parcel</a>}
        </div>
      </div>
      <section>
        <h2 className="font-semibold text-ink-900">History</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {events.filter((e) => e.kind !== "note").map((e) => (
            <li key={e.id} className="flex gap-3"><span className="w-36 shrink-0 text-ink-400">{new Date(e.created_at).toLocaleString()}</span><span>{e.message}</span></li>
          ))}
        </ul>
      </section>
      <p className="text-sm text-ink-500">Every kit is checked by a person before it's packed. Questions? Write to the address in the footer and quote {order.number}.</p>
    </div>
  );
}
