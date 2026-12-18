import { ELEC, type ElecId } from "@/lib/life/catalog";
import type { LifePlan } from "@/lib/life/plan";
import { compareLife, overheadShare, PROPOSED_BASE_USD, PROPOSED_MULTIPLIER } from "@/lib/production/costdown";
import { capacityPlan, STATIONS } from "@/lib/production/line";
import { lifeOf } from "@/lib/production/purchasing";
import { MODULE_COSTS, SUPPLIERS_DIR } from "@/lib/production/sources";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";

export const metadata = { title: "Suppliers, staffing and costs" };

/** A typical small living set: a Heart and two moving parts. Used to show the price change. */
function typicalSet(): Pick<LifePlan, "bom" | "nodes" | "electronicsUsd"> {
  const q: [ElecId, number][] = [["board", 3], ["usb_cable", 3], ["power_bank", 2], ["breadboard", 2], ["servo_cont", 2], ["servo_pos", 2], ["led_ring", 2], ["beam", 1], ["speaker", 1], ["jumpers", 1]];
  const bom = q.map(([id, qty]) => ({ id, name: ELEC[id].name, qty, each: ELEC[id].usd, total: ELEC[id].usd * qty, why: "" }));
  return { bom, nodes: [{}, {}, {}] as LifePlan["nodes"], electronicsUsd: bom.reduce((s, l) => s + l.total, 0) };
}

const usd = (n: number) => `$${n.toFixed(2)}`;

export default async function OpsPlan() {
  const orders = (await getStore().listOrders({ limit: 200 })).filter((o) => lifeOf(o)).slice(0, 6);
  const sets: { name: string; plan: Pick<LifePlan, "bom" | "nodes" | "electronicsUsd">; kit?: number }[] = [
    { name: "Typical small living set (Heart + 2 parts)", plan: typicalSet() },
    ...orders.map((o) => ({ name: `${o.number} ${o.title}`, plan: lifeOf(o)!, kit: o.kit_cents })),
  ];
  const cap = capacityPlan();
  return (
    <div className="space-y-10 text-sm">
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-ink-900">Make it alive: price today vs proposal</h2>
        <p className="text-ink-700">
          Proposal (not live): the price steps down as the parts get cheaper. At each buying stage, price = that stage&apos;s cost x{PROPOSED_MULTIPLIER} + ${PROPOSED_BASE_USD}, rounded up to the next $10 minus a cent. Checkout still uses today&apos;s rule (shop price x1.5 + $19), and should until the carrier boards are on the shelf: at shop prices a lower price loses money. Margins are after about 4% card fees.
        </p>
        <table className="w-full">
          <thead className="text-left text-ink-500">
            <tr><th className="py-1">Set</th><th>Parts</th><th>Board/battery/wire share</th><th>Today</th><th>With carrier board</th><th>With Core board</th><th>Cost now / carrier / core</th><th>Margin at each stage&apos;s price</th></tr>
          </thead>
          <tbody>
            {sets.map((s) => {
              const c = compareLife(s.plan);
              return (
                <tr key={s.name} className="border-t border-ink-100">
                  <td className="py-1.5">{s.name}{s.kit ? ` (kit ${money(s.kit)})` : ""}</td>
                  <td>{s.plan.nodes.length}</td>
                  <td>{Math.round(overheadShare(s.plan) * 100)}%</td>
                  <td>{money(c.currentCents)}</td>
                  <td className="font-bold text-wish-700">{money(c.carrierCents)}</td>
                  <td className="font-bold text-mint-700">{money(c.coreCents)}</td>
                  <td>{c.stages.map((x) => usd(x.totalUsd)).join(" / ")}</td>
                  <td>{c.margins.map((m, i) => <span key={i} className={m < 0 ? "text-coral-700" : ""}>{usd(m)} </span>)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <details>
          <summary className="cursor-pointer text-wish-700">Cost of every part at each stage</summary>
          <table className="mt-2 w-full">
            <thead className="text-left text-ink-500"><tr><th>Part</th><th>Now (shop)</th><th>Carrier (~100/mo)</th><th>Core (~1,000/mo)</th><th>How</th></tr></thead>
            <tbody>
              {(Object.keys(MODULE_COSTS) as ElecId[]).map((id) => (
                <tr key={id} className="border-t border-ink-100">
                  <td className="py-1">{ELEC[id].name}</td><td>{usd(MODULE_COSTS[id].v0)}</td><td>{usd(MODULE_COSTS[id].carrier)}</td><td>{usd(MODULE_COSTS[id].core)}</td><td className="text-ink-500">{MODULE_COSTS[id].note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-ink-900">The line, station by station</h2>
        <table className="w-full">
          <thead className="text-left text-ink-500"><tr><th className="py-1">Station</th><th>What happens</th><th>Who</th><th>Minutes (estimate)</th></tr></thead>
          <tbody>
            {STATIONS.map((s) => (
              <tr key={s.id} className="border-t border-ink-100">
                <td className="py-1.5 font-semibold">{s.name}</td><td>{s.does}</td><td>{s.who}</td>
                <td>{[`${s.minutes.perKit}/kit`, s.minutes.perHundredPieces ? `+${s.minutes.perHundredPieces}/100 pcs` : "", s.minutes.perNode ? `+${s.minutes.perNode}/part` : ""].filter(Boolean).join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full">
          <thead className="text-left text-ink-500"><tr><th className="py-1">Kits a month</th><th>Minutes a kit</th><th>Bench hours a month</th><th>People</th><th>Bench</th><th>Shipping</th><th>Buying</th></tr></thead>
          <tbody>
            {cap.map((c) => (
              <tr key={c.kitsPerMonth} className="border-t border-ink-100 align-top">
                <td className="py-1.5 font-semibold">{c.kitsPerMonth.toLocaleString()}</td><td>{c.minutesPerKit}</td><td>{c.hoursPerMonth}</td><td>{c.people}</td><td>{c.setup}</td><td>{c.fulfilment}</td><td>{c.buying}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-ink-900">Suppliers</h2>
        <p className="text-ink-600">Prices read on the supplier pages on the date shown, or marked estimate. Every order and every quote request waits for Dave&apos;s yes.</p>
        <table className="w-full">
          <thead className="text-left text-ink-500"><tr><th className="py-1">Supplier</th><th>For</th><th>Minimum</th><th>Lead time</th><th>Price</th><th>When</th></tr></thead>
          <tbody>
            {SUPPLIERS_DIR.map((s) => (
              <tr key={s.id} className="border-t border-ink-100 align-top">
                <td className="py-1.5 font-semibold">{s.source ? <a href={s.source} className="underline" rel="noreferrer" target="_blank">{s.name}</a> : s.name}</td>
                <td>{s.what}</td><td>{s.moq}</td><td>{s.lead}</td>
                <td>{s.price}{s.seen ? <span className="text-ink-400"> (seen {s.seen})</span> : null}</td>
                <td>{s.stage}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
