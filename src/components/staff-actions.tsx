"use client";
import { useActionState } from "react";
import { orderAction } from "@/app/admin/orders/[id]/actions";

const BUTTONS: Record<string, { action: string; label: string; style?: string }[]> = {
  in_review: [{ action: "approve", label: "Approve design" }, { action: "hold", label: "Put on hold" }, { action: "cancel", label: "Cancel", style: "danger" }],
  on_hold: [{ action: "approve", label: "Approve design" }, { action: "cancel", label: "Cancel", style: "danger" }],
  approved: [{ action: "send", label: "Send to supplier" }, { action: "hold", label: "Put on hold" }, { action: "cancel", label: "Cancel", style: "danger" }],
  placed: [{ action: "ship", label: "Mark shipped" }],
  shipped: [{ action: "deliver", label: "Mark delivered" }],
};

export default function StaffActions({ id, status, suppliers }: { id: string; status: string; suppliers: { id: string; label: string; ready: boolean }[] }) {
  const [state, action, pending] = useActionState(orderAction, null);
  const buttons = BUTTONS[status] ?? [];
  const field = "w-full rounded-xl border border-stone-300 px-3 py-2 text-sm";
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {status === "approved" && (
        <select name="supplier" className={field} defaultValue={suppliers.find((s) => s.ready)?.id}>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id} disabled={!s.ready}>{s.label}{s.ready ? "" : " (not set up)"}</option>
          ))}
        </select>
      )}
      {status === "placed" && <input name="tracking" placeholder="Tracking link (optional)" className={field} />}
      <textarea name="note" placeholder="Note (staff only; also used as the reason for hold or cancel)" rows={2} className={field} />
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => (
          <button key={b.action} name="action" value={b.action} disabled={pending} className={`rounded-full px-4 py-2 text-sm font-semibold ${b.style === "danger" ? "border border-red-300 text-red-700" : "bg-stone-900 text-white"}`}>{b.label}</button>
        ))}
        <button name="action" value="note" disabled={pending} className="rounded-full border border-stone-300 px-4 py-2 text-sm">Add note</button>
        {!["pending_payment", "refunded"].includes(status) && (
          <button name="action" value="refund" disabled={pending} className="rounded-full border border-stone-300 px-4 py-2 text-sm text-stone-600">Mark refunded</button>
        )}
      </div>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
    </form>
  );
}
