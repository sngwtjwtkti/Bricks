import Link from "next/link";
import type { Viewer } from "@/lib/auth";
import Logo from "./logo";

export default function Header({ viewer }: { viewer: Viewer }) {
  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <Link href="/" aria-label="Wishbrick home"><Logo /></Link>
        <nav className="flex items-center gap-1 text-[15px] font-bold text-ink-600 sm:gap-2">
          <Link href="/figure" className="rounded-xl px-3 py-2 hover:bg-wish-50 hover:text-wish-700">Your figure</Link>
          <Link href="/#how" className="hidden rounded-xl px-3 py-2 hover:bg-wish-50 hover:text-wish-700 sm:inline">How it works</Link>
          <Link href="/#pricing" className="hidden rounded-xl px-3 py-2 hover:bg-wish-50 hover:text-wish-700 sm:inline">Pricing</Link>
          <Link href="/developers" className="hidden rounded-xl px-3 py-2 hover:bg-wish-50 hover:text-wish-700 md:inline">Developers</Link>
          {viewer.isAdmin && <Link href="/admin" className="rounded-xl px-3 py-2 hover:bg-wish-50 hover:text-wish-700">Admin</Link>}
          {viewer.userId ? (
            <Link href="/account" className="btn-ghost ml-1 px-4 py-1.5 text-ink-800">My designs</Link>
          ) : (
            <Link href="/login" className="btn-brick btn-blue ml-1 px-4 py-1.5 text-[15px]">Sign in</Link>
          )}
        </nav>
      </div>
      <div className="brick-strip" />
    </header>
  );
}
