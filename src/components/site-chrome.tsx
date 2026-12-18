"use client";
/**
 * The site's frame, laid out from Dave's sketch (Dec 18 2026):
 * - website pages: announcement bar, then menu, logo in the middle, bag and account (search on the shop)
 * - app screens (create, mine, bag): the logo and the bag, like an app
 * - everywhere: a floating pill at the bottom with Create, Mine, Shop (the online store) and Account
 * - the bag opens as a bottom sheet over the page (bag-sheet.tsx), from the header and after adding
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { bagCount, openBag, useBag } from "./bag";
import { IconBag, IconBricks, IconClose, IconFigure, IconGamepad, IconGift, IconGrid, IconMenu, IconPlus, IconSearch, IconStore, IconUser } from "./icons";
import { Hills } from "./brand";
import Logo from "./logo";

const APP_ROUTES = ["/create", "/mine", "/bag", "/play"];
const isApp = (p: string) => APP_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));

function BagBadge({ size = 22 }: { size?: number }) {
  const n = bagCount(useBag());
  return (
    <span className="relative inline-flex">
      <IconBag size={size} />
      {n > 0 && <span className="absolute -right-2 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-sun-400 px-1 text-[11px] font-extrabold leading-none text-ink-900 ring-2 ring-cream">{n}</span>}
    </span>
  );
}

export function SiteHeader({ signedIn, isAdmin }: { signedIn: boolean; isAdmin: boolean }) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  if (path.startsWith("/admin")) return <AdminHeader />;
  const app = isApp(path);
  const onShop = path === "/shop" || path.startsWith("/shop/");
  const round = "grid h-11 w-11 place-items-center rounded-full text-ink-900 hover:bg-clay-100";
  return (
    <>
      {!app && (
        <div className="bg-sun-400 px-4 py-2 text-center text-[13px] font-bold text-ink-900">
          Designing is free · Real bricks, posted worldwide · <Link href="/gift-cards" className="underline decoration-2 underline-offset-2">Gift cards</Link>
        </div>
      )}
      <header className="sticky top-0 z-30 bg-cream/90 shadow-[0_1px_0_rgba(120,72,20,0.08)] backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-3">
          <div className="flex items-center">
            {!app && (
              <button type="button" onClick={() => setOpen(true)} className={round} aria-label="Open menu" aria-expanded={open}>
                <IconMenu />
              </button>
            )}
          </div>
          <Link href="/" aria-label="Wishbrick home" className="justify-self-center">
            <Logo />
          </Link>
          <div className="flex items-center justify-end gap-0.5">
            {!app && onShop && (
              <Link href="/shop?search=1" className={round} aria-label="Search the shop">
                <IconSearch />
              </Link>
            )}
            <button type="button" onClick={openBag} className={round} aria-label="Open bag" aria-haspopup="dialog">
              <BagBadge />
            </button>
            {!app && !onShop && (
              <Link href={signedIn ? "/account" : "/login"} className={round} aria-label={signedIn ? "Account" : "Sign in"}>
                <IconUser />
              </Link>
            )}
          </div>
        </div>
      </header>
      {open && <MenuDrawer close={() => setOpen(false)} signedIn={signedIn} isAdmin={isAdmin} />}
    </>
  );
}

function AdminHeader() {
  return (
    <header className="sticky top-0 z-30 bg-cream shadow-[0_1px_0_rgba(120,72,20,0.08)]">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <Link href="/" aria-label="Wishbrick home"><Logo /></Link>
        <span className="chip text-sm">Staff</span>
      </div>
    </header>
  );
}

function MenuDrawer({ close, signedIn, isAdmin }: { close: () => void; signedIn: boolean; isAdmin: boolean }) {
  const link = "flex items-center gap-3 rounded-2xl px-3 py-2.5 font-display text-[19px] font-extrabold tracking-tight text-ink-900 hover:bg-clay-100";
  const tiles = ["bg-coral-500 text-white", "bg-wish-500 text-white", "bg-sun-400 text-ink-900", "bg-mint-500 text-white", "bg-clay-300 text-ink-900", "bg-ink-900 text-white"];
  const items: [string, string, React.ReactNode][] = [
    ["/create", "Create a model", <IconPlus key="c" />],
    ["/shop", "Shop sets", <IconBricks key="s" />],
    ["/shop?group=characters", "Characters", <IconGrid key="ch" />],
    ["/figure", "Your own figure", <IconFigure key="f" />],
    ["/gift-cards", "Gift cards", <IconGift key="g" />],
    ["/play", "Play your kits", <IconGamepad key="p" />],
    ["/mine", "Mine", <IconBricks key="m" />],
  ];
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" aria-label="Close menu" onClick={close} className="absolute inset-0 bg-ink-950/40" />
      <nav className="absolute inset-y-0 left-0 flex w-[min(86vw,340px)] flex-col overflow-y-auto bg-cream p-4 shadow-2xl" onClick={(e) => (e.target as HTMLElement).closest("a") && close()}>
        <div className="mb-3 flex items-center justify-between">
          <Logo />
          <button type="button" onClick={close} className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink-100" aria-label="Close menu"><IconClose /></button>
        </div>
        {items.map(([href, label, icon], i) => (
          <Link key={href} href={href} className={link}>
            <span className={`grid h-10 w-10 place-items-center rounded-[0.8rem] shadow-[inset_0_-3px_0_rgba(0,0,0,0.16)] ${tiles[i]}`}>{icon}</span>
            {label}
          </Link>
        ))}
        <div className="my-3 h-px bg-ink-900/10" />
        <Link href="/#how" className={link}>How it works</Link>
        <Link href="/developers" className={link}>For developers</Link>
        {isAdmin && <Link href="/admin" className={link}>Staff</Link>}
        <Link href={signedIn ? "/account" : "/login"} className={link}>{signedIn ? "Account" : "Sign in"}</Link>
        <div className="-mx-4 -mb-4 mt-auto pt-8"><Hills /></div>
      </nav>
    </div>
  );
}

/** The floating pill at the bottom: Create, Mine, Shop (the online store), Account. */
export function BottomBar({ signedIn }: { signedIn: boolean }) {
  const path = usePathname() ?? "/";
  if (path.startsWith("/admin") || path.startsWith("/checkout")) return null;
  const items: [string, string, React.ReactNode, boolean][] = [
    ["/create", "Create", <IconPlus key="c" size={24} />, path === "/create"],
    ["/mine", "Mine", <IconBricks key="m" />, path.startsWith("/mine")],
    ["/shop", "Shop", <IconStore key="s" />, path === "/shop" || path.startsWith("/shop/")],
    [signedIn ? "/account" : "/login", "Account", <IconUser key="a" />, path.startsWith("/account") || path.startsWith("/login")],
  ];
  return (
    <nav aria-label="Quick menu" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-ink-900/95 p-1.5 shadow-[0_14px_34px_-8px_rgba(13,16,34,0.55)] ring-1 ring-white/10 backdrop-blur">
        {items.map(([href, label, icon, active], i) => (
          <Link
            key={label}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            className={`flex h-12 items-center justify-center gap-1.5 rounded-full font-display text-[15px] font-semibold transition ${
              i === 0 ? "bg-coral-500 px-4 font-extrabold text-white shadow-[inset_0_-3px_0_rgba(0,0,0,0.2)] hover:bg-coral-400" : active ? "w-14 bg-white/12 text-sun-300" : "w-14 text-white/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            {icon}
            {i === 0 && <span>{label}</span>}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** A short message that floats above the pill ("Added to your bag"). */
export function Toast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      setMsg(String((e as CustomEvent).detail ?? ""));
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 2200);
    };
    window.addEventListener("wb:toast", on);
    return () => {
      window.removeEventListener("wb:toast", on);
      clearTimeout(t);
    };
  }, []);
  if (!msg) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      <button type="button" onClick={openBag} className="flex items-center gap-2 rounded-full bg-ink-900 px-4 py-2.5 text-sm font-bold text-white shadow-lg">
        <IconBag size={18} /> {msg} · <span className="text-sun-300">View bag</span>
      </button>
    </div>
  );
}

/** The footer shows on website pages, not on the app screens. */
export function FooterGate({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "/";
  if (isApp(path) || path.startsWith("/admin")) return <div className="h-28" aria-hidden />;
  return <>{children}</>;
}
