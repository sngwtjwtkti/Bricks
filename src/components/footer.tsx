import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { Hills, StudType } from "./brand";
import { LogoMark } from "./logo";

const COLS: [string, [string, string][]][] = [
  ["Shop", [["/shop", "All sets"], ["/shop?group=characters", "Characters"], ["/figure", "Your own figure"], ["/gift-cards", "Gift cards"]]],
  ["Make", [["/create", "Create a model"], ["/mine", "Mine"], ["/#how", "How it works"], ["/developers", "API and MCP"]]],
  ["Help", [["/legal/terms", "Terms"], ["/legal/privacy", "Privacy"], [`mailto:${BRAND.supportEmail}`, "Contact"]]],
];

export default function Footer() {
  return (
    <footer className="mt-16 bg-gradient-to-b from-[#1d1f45] to-ink-950 pb-28 text-white">
      <div className="bg-cream"><Hills tone="dusk" className="h-16 sm:h-24" /></div>
      <div className="mx-auto max-w-7xl px-5 pt-8">
        <StudType text={"Build\nanything."} size={4.2} color="sun" />
        <div className="mt-6 flex items-center gap-2">
          <LogoMark size={28} />
          <span className="font-display text-[22px] font-extrabold tracking-[-0.045em]">wishbrick</span>
        </div>
        <p className="mt-2 max-w-md text-sm text-white/75">Say a little world out loud. We design it in real bricks and post you the box.</p>
        <div className="mt-8 grid grid-cols-3 gap-4 text-sm">
          {COLS.map(([title, links]) => (
            <div key={title}>
              <p className="font-display text-base text-sun-300">{title}</p>
              <ul className="mt-2 space-y-2">
                {links.map(([href, label]) => (
                  <li key={href}>
                    {href.startsWith("mailto:") ? <a href={href} className="font-semibold text-white/80 hover:text-white">{label}</a> : <Link href={href} className="font-semibold text-white/80 hover:text-white">{label}</Link>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-8 border-t border-white/15 pt-4 text-xs text-white/60">© {new Date().getFullYear()} {BRAND.name}. {BRAND.disclaimer}</p>
      </div>
    </footer>
  );
}
