import Link from "next/link";
import { notFound } from "next/navigation";
import StaffActions from "@/components/staff-actions";
import StatusPill from "@/components/status-pill";
import { loadDesign } from "@/lib/designs";
import FigurePreview from "@/components/figure-preview";
import { describeFigure, FIGURE_NOTE, figureParts, figureSpecFromNotes } from "@/lib/figure";
import { partsList } from "@/lib/engine/build";
import { renderSvg } from "@/lib/files";
import type { LifePlan } from "@/lib/life/plan";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";
import { SUPPLIERS } from "@/lib/suppliers";
import Production from "./production";

export default async function AdminOrder({ params }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  const store = getStore();
  const order = await store.getOrder(id);
  if (!order) notFound();
  const [events, found] = await Promise.all([store.listOrderEvents(order.id), loadDesign(order.design_id, order.version)]);
  const v = found?.version ?? null;
  const parts = v ? partsList(v.model) : [];
  const r = v?.model.report;
  const figure = figureSpecFromNotes(v?.notes);
  const life = (order.life_cents ?? 0) > 0 ? (order.life_plan as LifePlan | null) : null;
  const files = (f: string) => `/api/designs/${order.design_id}/files/${f}?v=${order.version}`;
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <div>
          <p className="text-sm text-ink-500">{order.number} · {order.email ?? "no email"} · {order.country}</p>
          <h1 className="text-2xl font-semibold text-ink-900">{order.title}</h1>
          <div className="mt-1 flex gap-3"><StatusPill status={order.status} /><Link href={`/d/${order.design_id}?v=${order.version}`} className="text-sm text-wish-700 underline">Open in studio (v{order.version})</Link></div>
        </div>
        {v ? (
          <>
            <div className="flex justify-center rounded-3xl bg-white p-4" dangerouslySetInnerHTML={{ __html: renderSvg(v, 12) }} />
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Fact label="Pieces" value={String(v.piece_count)} />
              <Fact label="Steps" value={String(v.model.steps.length)} />
              <Fact label="Stable" value={r?.ok ? "Yes" : "Check it"} warn={!r?.ok} />
              <Fact label="Engine" value={v.engine} />
            </div>
            {r && !r.ok && <p className="rounded-xl bg-sun-50 p-3 text-sm text-ink-900">The stability check flagged this build: {r.floating} loose parts. Look at it in the studio before approving.</p>}
            {figure && (
              <div className="plate flex flex-wrap items-center gap-5 p-4 text-sm">
                <FigurePreview spec={figure} size={140} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink-900">Print sheet for the figure shop</p>
                  <p className="mt-1 text-ink-700">{figure.name}: {describeFigure(figure)}.</p>
                  <p className="mt-2 text-ink-500">Made from: {figure.source === "photo" ? "a photo, matched in the customer's browser (we never received the photo)" : figure.source === "preset" ? "a ready-made character" : "the figure builder"}.</p>
                  <ul className="mt-2 space-y-0.5 text-ink-700">
                    {figureParts(figure).map((p, i) => <li key={i}><span className="font-mono">{p.part}</span> {p.name}, {p.color}{p.note ? ` (${p.note})` : ""}</li>)}
                  </ul>
                </div>
              </div>
            )}
            {v.notes.filter((n) => !n.startsWith(FIGURE_NOTE)).length > 0 && <ul className="list-disc pl-5 text-sm text-ink-600">{v.notes.filter((n) => !n.startsWith(FIGURE_NOTE)).map((n, i) => <li key={i}>{n}</li>)}</ul>}
            <div className="flex flex-wrap gap-2 text-sm">
              {[["pdf", "Booklet PDF"], ["csv", "Parts CSV"], ["xml", "BrickLink XML"], ["ldr", "LDraw model"]].map(([f, l]) => (
                <a key={f} href={files(f)} className="btn-ghost px-3 py-1">{l}</a>
              ))}
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-ink-500"><tr><th className="py-1">Part</th><th>Colour</th><th>Qty</th></tr></thead>
              <tbody>
                {parts.map((p) => (
                  <tr key={`${p.part}-${p.color}`} className="border-t border-ink-100"><td className="py-1">{p.name} <span className="text-ink-400">{p.part}</span></td><td>{p.color}</td><td>{p.qty}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="text-coral-700">The design version for this order is missing.</p>
        )}
        {order.paid_at && <Production order={order} model={v?.model ?? null} life={life} />}
        {life && (
          <section className="space-y-3 rounded-3xl border-2 border-sun-300 bg-sun-50 p-5 shadow-[0_3px_0_var(--color-sun-300)] text-sm">
            <h2 className="text-lg font-bold text-ink-900">Electronics to pack ({life.nodes.length} parts)</h2>
            <p className="text-ink-700">
              For each part: flash the code with that part number (Arduino: board XIAO_ESP32S3, WAKU_ROLE=ROLE_GENERATED, WAKU_NODE as below, waku_generated.h from{" "}
              <a className="underline" href={files("waku")}>this order&apos;s firmware</a>), plug in every port, run the bench test (the Heart&apos;s page shows every port), then bag and label it.
            </p>
            {life.nodes.map((n, i) => (
              <div key={n.id} className="rounded-2xl bg-white p-3">
                <p className="font-semibold text-ink-900">WAKU_NODE {i} · {n.label} <span className="font-normal text-ink-500">({n.hides})</span></p>
                <ul className="mt-1 list-disc pl-5 text-ink-600">
                  {n.ports.map((p) => (
                    <li key={p.name}>{p.pin}: {p.does} <span className="text-ink-400">({p.part})</span></li>
                  ))}
                </ul>
              </div>
            ))}
            <table className="w-full">
              <thead className="text-left text-ink-500"><tr><th className="py-1">Electronics</th><th>Qty</th><th>Each</th></tr></thead>
              <tbody>
                {life.bom.map((b) => (
                  <tr key={b.id} className="border-t border-sun-200"><td className="py-1">{b.name}</td><td>{b.qty}</td><td>{money(Math.round(b.each * 100))}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-ink-500">Parts at shop price: {money(Math.round(life.electronicsUsd * 100))}. Customer paid {money(order.life_cents)} for the add-on.</p>
          </section>
        )}
      </div>
      <aside className="space-y-6">
        <div className="plate p-5 text-sm">
          <p>Kit {money(order.kit_cents)}{order.life_cents ? ` · Alive ${money(order.life_cents)}` : ""} · Shipping {money(order.shipping_cents)}{order.tax_cents ? ` · Tax ${money(order.tax_cents)}` : ""}</p>
          <p className="font-semibold">Total {money(order.total_cents, order.currency)}</p>
          {order.shipping_address && (
            <p className="mt-2 text-ink-600">{[order.shipping_address.name, order.shipping_address.line1, order.shipping_address.line2, order.shipping_address.city, order.shipping_address.state, order.shipping_address.postal_code, order.shipping_address.country].filter(Boolean).join(", ")}</p>
          )}
          {order.supplier && <p className="mt-2">Supplier: {order.supplier} · {order.supplier_order_id} · {order.supplier_status}</p>}
          {order.stripe_payment_intent && <p className="mt-2 text-ink-400">Stripe payment {order.stripe_payment_intent}</p>}
        </div>
        <StaffActions id={order.id} status={order.status} suppliers={SUPPLIERS.map((s) => ({ id: s.id, label: s.label, ready: s.ready() }))} />
        <div>
          <h2 className="font-semibold text-ink-900">History</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {events.map((e) => (
              <li key={e.id}><span className="text-ink-400">{new Date(e.created_at).toLocaleString()} · {e.actor}</span><br />{e.message}</li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${warn ? "bg-sun-50" : "bg-white"}`}>
      <p className="text-xs text-ink-500">{label}</p>
      <p className="font-semibold text-ink-900">{value}</p>
    </div>
  );
}
