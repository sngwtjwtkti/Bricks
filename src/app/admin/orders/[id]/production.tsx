import Link from "next/link";
import { toggleStep } from "@/app/admin/ops/actions";
import type { Model } from "@/lib/engine/build";
import type { LifePlan } from "@/lib/life/plan";
import { listSteps } from "@/lib/ops/db";
import { bagPlan, checklistFor, STATIONS } from "@/lib/ops/line";
import type { OrderRow } from "@/lib/store";

/** The order's own checklist on the line, with a tick per step, and the packing list. */
export default async function Production({ order, model, life }: { order: OrderRow; model: Model | null; life: LifePlan | null }) {
  const bags = model ? bagPlan(model) : [];
  const steps = checklistFor({ pieces: order.piece_count, bags: Math.max(1, bags.length), life, country: order.country });
  const done = new Map((await listSteps([order.id])).map((s) => [s.key, s]));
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
