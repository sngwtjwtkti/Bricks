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
        <span className="font-bold text-stone-900">Staff</span>
        <Link href="/admin" className="text-orange-700">Orders</Link>
        <Link href="/admin/designs" className="text-orange-700">Designs and blocked prompts</Link>
        {demoMode() && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Demo mode: data lives in memory and resets</span>}
      </nav>
      {children}
    </div>
  );
}
