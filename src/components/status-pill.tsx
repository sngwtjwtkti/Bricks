const LABELS: Record<string, [string, string]> = {
  pending_payment: ["Awaiting payment", "bg-stone-100 text-stone-600"],
  in_review: ["Being checked", "bg-amber-100 text-amber-800"],
  approved: ["Approved", "bg-blue-100 text-blue-800"],
  placed: ["Being packed", "bg-blue-100 text-blue-800"],
  shipped: ["Shipped", "bg-green-100 text-green-800"],
  delivered: ["Delivered", "bg-green-100 text-green-800"],
  on_hold: ["On hold", "bg-amber-100 text-amber-800"],
  cancelled: ["Cancelled", "bg-stone-200 text-stone-600"],
  refunded: ["Refunded", "bg-stone-200 text-stone-600"],
  queued: ["Queued", "bg-stone-100 text-stone-600"],
  running: ["Designing", "bg-blue-100 text-blue-800"],
  ready: ["Ready", "bg-green-100 text-green-800"],
  failed: ["Failed", "bg-red-100 text-red-700"],
  blocked: ["Blocked", "bg-red-100 text-red-700"],
};

export default function StatusPill({ status }: { status: string }) {
  const [label, cls] = LABELS[status] ?? [status, "bg-stone-100 text-stone-600"];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}
