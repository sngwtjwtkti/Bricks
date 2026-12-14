import Link from "next/link";
import { BRAND } from "@/lib/brand";

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-stone-200 bg-white/60">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-sm text-stone-500 sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} {BRAND.name}. {BRAND.disclaimer}</p>
        <nav className="flex gap-4">
          <Link href="/developers" className="hover:text-stone-800">API</Link>
          <Link href="/legal/terms" className="hover:text-stone-800">Terms</Link>
          <Link href="/legal/privacy" className="hover:text-stone-800">Privacy</Link>
          <a href={`mailto:${BRAND.supportEmail}`} className="hover:text-stone-800">Contact</a>
        </nav>
      </div>
    </footer>
  );
}
