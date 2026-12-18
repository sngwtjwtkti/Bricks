import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { LogoMark } from "./logo";

const COLS: [string, [string, string][]][] = [
  ["Shop", [["/shop", "All sets"], ["/shop?group=characters", "Characters"], ["/figure", "Your own figure"], ["/gift-cards", "Gift cards"]]],
  ["Make", [["/create", "Create a model"], ["/mine", "Mine"], ["/#how", "How it works"], ["/developers", "API and MCP"]]],
  ["Help", [["/legal/terms", "Terms"], ["/legal/privacy", "Privacy"], [`mailto:${BRAND.supportEmail}`, "Contact"]]],
];

export default function Footer() {
  return (
    <footer className="stud-bg-blue mt-16 rounded-t-[2rem] pb-28 text-wish-50">
      <div className="mx-auto max-w-7xl px-5 pt-10">
        <div className="flex items-center gap-2">
          <LogoMark size={30} />
          <span className="font-display text-xl font-semibold text-white">{BRAND.name}</span>
        </div>
        <p className="mt-2 max-w-md text-sm text-wish-100">Make a wish in words. We design it from real bricks and ship you the kit.</p>
        <div className="mt-8 grid grid-cols-3 gap-4 text-sm">
          {COLS.map(([title, links]) => (
            <div key={title}>
              <p className="font-display text-base font-semibold text-white">{title}</p>
              <ul className="mt-2 space-y-2">
                {links.map(([href, label]) => (
                  <li key={href}>
                    {href.startsWith("mailto:") ? <a href={href} className="font-semibold text-wish-100 hover:text-white">{label}</a> : <Link href={href} className="font-semibold text-wish-100 hover:text-white">{label}</Link>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-8 border-t border-white/15 pt-4 text-xs text-wish-200">© {new Date().getFullYear()} {BRAND.name}. {BRAND.disclaimer}</p>
      </div>
    </footer>
  );
}
