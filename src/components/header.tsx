import Link from "next/link";
import type { Viewer } from "@/lib/auth";
import Logo from "./logo";

export default function Header({ viewer }: { viewer: Viewer }) {
  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-[#fffbf5]/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <Link href="/" aria-label="Home"><Logo /></Link>
        <nav className="flex items-center gap-4 text-sm font-medium text-stone-600">
          <Link href="/#how" className="hidden hover:text-stone-900 sm:inline">How it works</Link>
          <Link href="/#pricing" className="hidden hover:text-stone-900 sm:inline">Pricing</Link>
          <Link href="/developers" className="hidden hover:text-stone-900 md:inline">Developers</Link>
          {viewer.isAdmin && <Link href="/admin" className="hover:text-stone-900">Admin</Link>}
          {viewer.userId ? (
            <Link href="/account" className="rounded-full border border-stone-300 px-3 py-1.5 hover:border-stone-500">My designs</Link>
          ) : (
            <Link href="/login" className="rounded-full bg-stone-900 px-4 py-1.5 text-white hover:bg-stone-700">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
