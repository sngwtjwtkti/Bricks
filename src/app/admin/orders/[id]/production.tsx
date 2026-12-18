import Link from "next/link";
import { makeIdentity, recordBoard, toggleStep } from "@/app/admin/ops/actions";
import { wifiQrText } from "@/lib/kit";
import type { Model } from "@/lib/engine/build";
import type { LifePlan } from "@/lib/life/plan";
import { getJob, listBoards, listSteps } from "@/lib/production/db";
import { bagPlan, checklistFor, STATIONS } from "@/lib/production/line";
import type { OrderRow } from "@/lib/store";

/** The order's own checklist on the line, with a tick per step, and the packing list. */
export default async function Production({ order, model, life }: { order: OrderRow; model: Model | null; life: LifePlan | null }) {
  const bags = model ? bagPlan(model) : [];
  const steps = checklistFor({ pieces: order.piece_count, bags: Math.max(1, bags.length), life, country: order.country });
  const [stepRows, job, boards] = await Promise.all([listSteps([order.id]), life ? getJob(order.id) : null, life ? listBoards(order.id) : []]);
  const done = new Map(stepRows.map((s) => [s.key, s]));
  const id = job?.identity ?? null;
  const stationName = (id: string) => STATIONS.find((s) => s.id === id)?.name ?? id;
  return (
    <section id="line" className="space-y-4 rounded-3xl bg-white p-5 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-ink-900">Production line ({steps.filter((s) => done.has(s.key)).length}/{steps.length})</h2>
        <Link href={`/admin/orders/${order.id}/label`} className="btn-ghost px-3 py-1">Packing slip and label</Link>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s) => {
          const d = done.get(s.key);
          return (
            <li key={s.key} className="flex items-start gap-3">
              <form action={toggleStep}>
                <input type="hidden" name="order" value={order.id} />
                <input type="hidden" name="key" value={s.key} />
                <input type="hidden" name="label" value={s.label} />
                <input type="hidden" name="done" value={d ? "0" : "1"} />
                <button aria-label={d ? `Undo: ${s.label}` : `Done: ${s.label}`} className={`mt-0.5 h-5 w-5 rounded-md border-2 ${d ? "border-mint-600 bg-mint-500 text-white" : "border-ink-300 bg-white"}`}>{d ? "✓" : ""}</button>
              </form>
              <div className="min-w-0 flex-1">
                <p className={d ? "text-ink-500 line-through" : "text-ink-900"}><span className="text-ink-400">{stationName(s.station)} · </span>{s.label}</p>
                {s.detail && <p className="text-xs text-ink-500">{s.detail}</p>}
                {d && <p className="text-xs text-ink-400">{d.done_by} · {new Date(d.done_at).toLocaleString()}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {life && (
        <div className="space-y-3 rounded-2xl bg-sun-50 p-4">
          <p className="font-bold text-ink-900">Flashing and test station</p>
          {id ? (
            <div className="space-y-1">
              <p>Kit Wi-Fi <span className="font-mono">{id.ssid}</span> · password <span className="font-mono">{id.pass}</span> · radio key <span className="font-mono">0x{id.magic.toString(16).toUpperCase()}</span> · firmware {id.fw}</p>
              <p className="text-ink-600">Save <a className="underline" href={`/admin/orders/${order.id}/kit-header`}>waku_kit.h</a> and <a className="underline" href={`/api/designs/${order.design_id}/files/waku?v=${order.version}`}>waku_generated.h</a> into firmware/waku_node/, then for each board set WAKU_NODE and upload. Pairing card QR text: <span className="font-mono text-xs">{wifiQrText(id)}</span></p>
            </div>
          ) : (
            <form action={makeIdentity}>
              <input type="hidden" name="order" value={order.id} />
              <button className="btn-brick btn-blue px-3 py-1">Make kit identity (Wi-Fi name, password, radio key)</button>
            </form>
          )}
          <table className="w-full">
            <thead className="text-left text-ink-500"><tr><th>WAKU_NODE</th><th>Part</th><th>Board MAC</th><th>Result</th></tr></thead>
            <tbody>
              {life.nodes.map((n, i) => {
                const b = boards.find((x) => x.node_id === n.id);
                return (
                  <tr key={n.id} className="border-t border-sun-200 align-top">
                    <td className="py-1.5">{i}</td>
                    <td>{n.label}<br /><span className="text-xs text-ink-500">{n.ports.map((p) => `${p.pin} ${p.kind}`).join(", ") || "Heart"}</span></td>
                    <td colSpan={2}>
                      {b ? <p className={b.test_passed ? "text-mint-700" : "text-coral-700"}>{b.board_mac ?? "no MAC"} · {b.test_passed ? "passed" : "failed"} · fw {b.fw_sha}</p> : null}
                      <form action={recordBoard} className="mt-1 flex flex-wrap gap-1">
                        <input type="hidden" name="order" value={order.id} />
                        <input type="hidden" name="index" value={i} />
                        <input name="mac" placeholder="MAC from the serial monitor" defaultValue={b?.board_mac ?? ""} className="field w-48 py-1 text-xs" />
                        <button name="result" value="pass" disabled={!id} className="btn-ghost px-2 py-1 text-mint-700">Passed</button>
                        <button name="result" value="fail" disabled={!id} className="btn-ghost px-2 py-1 text-coral-700">Failed</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-xs text-ink-500">Bench test: on the Heart&apos;s page every motor turns both ways, every servo sweeps, every light shows red, green and blue, every sensor triggers, and the part shows as joined.</p>
        </div>
      )}
      {bags.length > 0 && (
        <details>
          <summary className="cursor-pointer text-wish-700">Bags ({bags.length})</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {bags.map((b) => <li key={b.bag}>Bag {b.bag}: booklet steps {b.fromStep}-{b.toStep}, {b.pieces} pieces</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
