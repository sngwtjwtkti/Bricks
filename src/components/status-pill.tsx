const LABELS: Record<string, [string, string]> = {
  pending_payment: ["Awaiting payment", "bg-ink-100 text-ink-600"],
  in_review: ["Being checked", "bg-sun-100 text-ink-900"],
  approved: ["Approved", "bg-wish-100 text-wish-800"],
  placed: ["Being packed", "bg-wish-100 text-wish-800"],
  shipped: ["Shipped", "bg-mint-100 text-mint-700"],
  delivered: ["Delivered", "bg-mint-100 text-mint-700"],
  on_hold: ["On hold", "bg-sun-100 text-ink-900"],
  cancelled: ["Cancelled", "bg-ink-200 text-ink-600"],
  refunded: ["Refunded", "bg-ink-200 text-ink-600"],
  queued: ["Queued", "bg-ink-100 text-ink-600"],
  running: ["Designing", "bg-wish-100 text-wish-800"],
  ready: ["Ready", "bg-mint-100 text-mint-700"],
  failed: ["Failed", "bg-coral-100 text-coral-700"],
  blocked: ["Blocked", "bg-coral-100 text-coral-700"],
};

export default function StatusPill({ status }: { status: string }) {
  const [label, cls] = LABELS[status] ?? [status, "bg-ink-100 text-ink-600"];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}
