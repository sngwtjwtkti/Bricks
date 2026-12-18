import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { demoMode } from "@/lib/config";

export const metadata = { title: "Admin" };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const v = await getViewer();
  if (!v.isAdmin) notFound();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8">
      <nav className="mb-6 flex flex-wrap items-center gap-4 text-sm">
        <span className="font-bold text-ink-900">Staff</span>
        <Link href="/admin" className="text-wish-700">Orders</Link>
        <Link href="/admin/ops" className="text-wish-700">Production and supply</Link>
        <Link href="/admin/designs" className="text-wish-700">Designs and blocked prompts</Link>
        {demoMode() && <span className="rounded-full bg-sun-100 px-2 py-0.5 text-ink-900">Demo mode: data lives in memory and resets</span>}
      </nav>
      {children}
    </div>
  );
}
