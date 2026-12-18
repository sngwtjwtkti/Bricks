import { notFound } from "next/navigation";
import { saveParcelForm } from "@/app/admin/ops/actions";
import { loadDesign } from "@/lib/designs";
import { getJob, getParcel } from "@/lib/production/db";
import { HEART_URL } from "@/lib/kit";
import { bagPlan } from "@/lib/production/line";
import { lifeOf } from "@/lib/production/purchasing";
import { boxFor, customsFor, estimateWeight } from "@/lib/production/ship";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";

export const metadata = { title: "Packing slip and label" };

/**
 * Packing slip and shipping label stub. No carrier is connected yet: this prints our own label and
 * customs lines; the carrier's own label replaces the bottom half once an account exists.
 */
export default async function LabelPage({ params }: PageProps<"/admin/orders/[id]/label">) {
  const { id } = await params;
  const order = await getStore().getOrder(id);
  if (!order) notFound();
  const found = await loadDesign(order.design_id, order.version);
  const life = lifeOf(order);
  const bags = found?.version ? bagPlan(found.version.model) : [];
  const [parcel, job] = await Promise.all([getParcel(order.id), life ? getJob(order.id) : null]);
  const customs = customsFor(order, life);
  const weight = parcel?.weight_g ?? estimateWeight(order, life);
  const a = order.shipping_address ?? {};
  return (
    <div className="mx-auto max-w-2xl space-y-6 text-sm">
      <section className="rounded-3xl bg-white p-6">
        <h1 className="text-xl font-bold text-ink-900">Packing slip · {order.number}</h1>
        <p className="text-ink-600">{order.title} · {order.piece_count} pieces · version {order.version}</p>
        <h2 className="mt-4 font-semibold">In the box</h2>
        <ul className="mt-1 list-disc pl-5">
          {bags.map((b) => <li key={b.bag}>Bag {b.bag} (steps {b.fromStep}-{b.toStep}, {b.pieces} pieces)</li>)}
          <li>Spares bag</li>
          <li>Printed booklet (order {order.number})</li>
          {life?.nodes.map((n, i) => <li key={n.id}>Pouch {i + 1}: {n.label} (WAKU_NODE {i}, radio {n.id}) with {n.ports.length} plug{n.ports.length === 1 ? "" : "s"}</li>)}
          {life && <li>Pairing card: Wi-Fi {job?.identity ? <b className="font-mono">{job.identity.ssid}</b> : "(make the kit identity first)"}{job?.identity ? <> password <b className="font-mono">{job.identity.pass}</b></> : null}, then open {HEART_URL}</li>}
          {life && <li>microSD card with the sounds (in the Heart&apos;s speaker), USB cable</li>}
        </ul>
        {life && (
          <table className="mt-3 w-full">
            <thead className="text-left text-ink-500"><tr><th>Electronics</th><th>Qty</th></tr></thead>
            <tbody>{life.bom.map((b) => <tr key={b.id} className="border-t border-ink-100"><td className="py-0.5">{b.name}</td><td>{b.qty}</td></tr>)}</tbody>
          </table>
        )}
      </section>

      <section className="rounded-3xl border-2 border-dashed border-ink-300 bg-white p-6">
        <p className="text-xs uppercase text-ink-400">Shipping label (stub, no carrier connected)</p>
        <p className="mt-2 font-bold">From: Wishbrick (Doorstep Labs LLC)</p>
        <p className="mt-3 text-lg font-bold">{a.name ?? "No name"}</p>
        <p>{[a.line1, a.line2].filter(Boolean).join(", ")}</p>
        <p>{[a.city, a.state, a.postal_code].filter(Boolean).join(" ")}</p>
        <p className="font-bold">{a.country ?? order.country}</p>
        <p className="mt-3">Order {order.number} · {boxFor(order)} · {weight} g{parcel?.weight_g ? "" : " (estimate: weigh it)"}</p>
        {customs.battery && <p className="mt-2 rounded-lg border-2 border-ink-900 p-2 font-bold">{customs.battery}</p>}
      </section>

      {!customs.domestic && (
        <section className="rounded-3xl bg-white p-6">
          <h2 className="font-semibold">Customs</h2>
          <table className="mt-2 w-full">
            <thead className="text-left text-ink-500"><tr><th>Contents</th><th>HS</th><th>Qty</th><th>Value</th><th>Origin</th></tr></thead>
            <tbody>{customs.lines.map((l, i) => <tr key={i} className="border-t border-ink-100"><td className="py-1">{l.description}</td><td>{l.hs}</td><td>{l.qty}</td><td>{money(Math.round(l.valueUsd * 100))}</td><td>{l.origin}</td></tr>)}</tbody>
          </table>
          <p className="mt-2 text-ink-600">Total {money(Math.round(customs.totalUsd * 100))}. {customs.note}</p>
        </section>
      )}

      <form action={saveParcelForm} className="plate grid gap-2 p-5 sm:grid-cols-2">
        <input type="hidden" name="order" value={order.id} />
        <label>Weight (g)<input name="weight_g" type="number" defaultValue={parcel?.weight_g ?? ""} className="field" /></label>
        <label>Box<input name="box" defaultValue={parcel?.box ?? boxFor(order)} className="field" /></label>
        <label>Carrier<input name="carrier" defaultValue={parcel?.carrier ?? ""} placeholder="DHL, UPS, Israel Post…" className="field" /></label>
        <label>Tracking<input name="tracking" defaultValue={parcel?.tracking ?? ""} className="field" /></label>
        <button className="btn-brick btn-blue px-4 py-2 sm:col-span-2">Save parcel</button>
      </form>
      <p className="text-xs text-ink-500">To send the customer the shipped email, use &quot;Mark shipped&quot; on the order page with the tracking link.</p>
    </div>
  );
}
