import Link from "next/link";

const TABS = [
  ["/admin/ops", "Production line"],
  ["/admin/ops/purchasing", "Supplier orders"],
  ["/admin/ops/stock", "Electronics stock"],
  ["/admin/ops/plan", "Suppliers, staffing and costs"],
];

export default function OpsLayout({ children }: LayoutProps<"/admin/ops">) {
  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map(([href, label]) => (
          <Link key={href} href={href} className="rounded-full border border-ink-200 bg-white px-3 py-1 text-sm text-ink-700">{label}</Link>
        ))}
      </div>
      {children}
    </div>
  );
}
