import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { LogoMark } from "./logo";

export default function Footer() {
  return (
    <footer className="stud-bg-blue mt-20 text-wish-50">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <LogoMark size={30} />
            <span className="font-display text-xl font-semibold text-white">{BRAND.name}</span>
          </div>
          <p className="mt-2 max-w-xl text-sm text-wish-100">Make a wish in words. We design it from real bricks and ship you the kit.</p>
          <p className="mt-4 text-xs text-wish-200">© {new Date().getFullYear()} {BRAND.name}. {BRAND.disclaimer}</p>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm font-bold">
          {[
            ["/developers", "API"],
            ["/legal/terms", "Terms"],
            ["/legal/privacy", "Privacy"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-xl bg-white/10 px-3 py-1.5 hover:bg-white/20">{label}</Link>
          ))}
          <a href={`mailto:${BRAND.supportEmail}`} className="rounded-xl bg-white/10 px-3 py-1.5 hover:bg-white/20">Contact</a>
        </nav>
      </div>
    </footer>
  );
}
