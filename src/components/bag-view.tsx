"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FIGURE_PRICE_CENTS, type FigureSpec } from "@/lib/figure";
import { money, SHIP_COUNTRIES, shippingFor } from "@/lib/pricing";
import { characterById, setBySlug, type GiftStyle } from "@/lib/shop";
import { clearBag, setAlive, setQty, useBag, type BagLine } from "./bag";
import { GiftCardArt } from "./gift-card-maker";
import { IconBag, IconClose } from "./icons";
import { StillOrFlat } from "./shop-cards";

const regionName = new Intl.DisplayNames(["en"], { type: "region" });

function describe(l: BagLine): { title: string; sub: string; cents: number | null; pic: React.ReactNode; href?: string } {
  if (l.kind === "set") {
    const s = setBySlug(l.slug);
    return { title: s?.name ?? "Set", sub: s ? `${s.pieces} pieces` : "No longer in the shop", cents: s?.cents ?? null, href: `/shop/sets/${l.slug}`, pic: s ? <Image src={s.image} alt="" width={160} height={120} className="h-full w-full object-contain" /> : null };
  }
  if (l.kind === "character") {
    const c = characterById(l.id);
    return { title: c?.name ?? "Character", sub: "Printed figure with a display plate", cents: c ? FIGURE_PRICE_CENTS : null, pic: c ? <StillOrFlat spec={c.spec} size={64} /> : null };
  }
  if (l.kind === "figure") return { title: (l.spec as FigureSpec).name, sub: "Your own figure", cents: FIGURE_PRICE_CENTS, pic: <StillOrFlat spec={l.spec} size={64} /> };
  if (l.kind === "design") return { title: l.title, sub: "Your design, priced by size at checkout", cents: null, href: `/d/${l.id}`, pic: null };
  return { title: `Gift card for ${l.to}`, sub: `Emailed to ${l.email}`, cents: l.cents, pic: <div className="w-full p-1"><GiftCardArt cents={l.cents} style={l.style as GiftStyle} small /></div> };
}

type AliveQuote = { cents: number | null; parts: number; summary: string };
const aliveCache = new Map<string, AliveQuote | "loading" | "error">();

/** The "Make it alive" price for a set or design line, from the server's own planner (free, no AI). */
function useAliveQuote(l: BagLine): AliveQuote | null {
  const q = l.kind === "set" ? `set=${encodeURIComponent(l.slug)}` : l.kind === "design" ? `design=${encodeURIComponent(l.id)}` : null;
  const [, bump] = useState(0);
  useEffect(() => {
    if (!q || aliveCache.has(q)) return;
    aliveCache.set(q, "loading");
    fetch(`/api/bag/alive?${q}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((v: AliveQuote) => aliveCache.set(q, v))
      .catch(() => aliveCache.set(q, "error"))
      .finally(() => bump((n) => n + 1));
  }, [q]);
  const v = q ? aliveCache.get(q) : undefined;
  return v && typeof v === "object" ? v : null;
}

function AliveRow({ line }: { line: BagLine }) {
  const q = useAliveQuote(line);
  if (line.kind !== "set" && line.kind !== "design") return null;
  if (!q || q.cents === null) return null;
  const on = !!line.alive;
  return (
    <label className={`mt-2 flex cursor-pointer items-start gap-2 rounded-xl p-2 text-sm ${on ? "bg-mint-50" : "bg-cream"}`}>
      <input type="checkbox" checked={on} onChange={(e) => setAlive(line.key, e.target.checked)} className="mt-0.5 h-4 w-4 accent-mint-600" />
      <span className="min-w-0 flex-1">
        <span className="font-bold text-ink-900">Make it alive</span>
        <span className="font-bold text-ink-700"> +{money(q.cents)}</span>
        <span className="block text-xs font-semibold text-ink-500">{q.parts} electronic board{q.parts === 1 ? "" : "s"}, loaded with this set&apos;s code. Your phone is the controller. Ages 14+.</span>
      </span>
    </label>
  );
}

function aliveCents(l: BagLine): number {
  if ((l.kind !== "set" && l.kind !== "design") || !l.alive) return 0;
  const v = aliveCache.get(l.kind === "set" ? `set=${encodeURIComponent(l.slug)}` : `design=${encodeURIComponent(l.id)}`);
  return v && typeof v === "object" && v.cents !== null ? v.cents : 0;
}

export default function BagView() {
  const lines = useBag();
  const router = useRouter();
  const [country, setCountry] = useState("US");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const buyable = lines.filter((l) => l.kind !== "gift");
  const gifts = lines.filter((l) => l.kind === "gift");
  const sub = buyable.reduce((n, l) => n + ((describe(l).cents ?? 0) + aliveCents(l)) * l.qty, 0);
  const ship = buyable.length ? shippingFor(country) : 0;

  const checkout = async () => {
    setErr(null);
    setBusy(true);
    try {
      const body = { country, lines: buyable.map((l) => (l.kind === "set" ? { kind: l.kind, slug: l.slug, qty: l.qty, alive: !!l.alive } : l.kind === "character" ? { kind: l.kind, id: l.id, qty: l.qty } : l.kind === "figure" ? { kind: l.kind, spec: l.spec, qty: l.qty } : { kind: "design", id: (l as { id: string }).id, qty: l.qty, alive: !!(l as { alive?: boolean }).alive })) };
      const res = await fetch("/api/bag/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error?.message ?? "Something went wrong.");
      clearBag(buyable.map((l) => l.key));
      if (String(data.url).startsWith("/")) router.push(data.url);
      else window.location.assign(data.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  };

  if (!lines.length)
    return (
      <div className="mt-10 flex flex-col items-center text-center">
        <span className="stage grid h-24 w-24 place-items-center rounded-[1.75rem] text-ink-900"><IconBag size={38} /></span>
        <p className="mt-4 font-display text-2xl font-semibold text-ink-900">Your bag is empty</p>
        <p className="mt-1 text-[15px] font-semibold text-ink-500">Tap the + on any set or character to add it.</p>
        <div className="mt-5 grid w-full max-w-xs gap-2">
          <Link href="/shop" className="btn-brick py-3 text-lg">Shop sets</Link>
          <Link href="/create" className="btn-ghost justify-center py-3 font-display text-[16px] font-semibold text-ink-900">Create your own</Link>
        </div>
      </div>
    );

  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {lines.map((l) => {
          const d = describe(l);
          return (
            <li key={l.key} className="plate flex gap-3 p-3">
              <div className="stage grid h-20 w-24 shrink-0 place-items-center overflow-hidden rounded-xl">{d.pic}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  {d.href ? <Link href={d.href} className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold text-ink-900">{d.title}</Link> : <p className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold text-ink-900">{d.title}</p>}
                  <button type="button" onClick={() => setQty(l.key, 0)} aria-label={`Remove ${d.title}`} className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-full text-ink-400 hover:bg-ink-100 hover:text-ink-800"><IconClose size={18} /></button>
                </div>
                <p className="truncate text-sm font-semibold text-ink-500">{d.sub}</p>
                <div className="mt-2 flex items-center justify-between">
                  {l.kind === "gift" ? <span className="text-sm font-bold text-ink-500">1 card</span> : (
                    <span className="flex items-center rounded-full bg-cream">
                      <button type="button" onClick={() => setQty(l.key, l.qty - 1)} className="h-8 w-8 text-lg font-bold" aria-label="One less">−</button>
                      <span className="w-6 text-center font-bold" aria-live="polite">{l.qty}</span>
                      <button type="button" onClick={() => setQty(l.key, l.qty + 1)} className="h-8 w-8 text-lg font-bold" aria-label="One more" disabled={l.qty >= 5}>+</button>
                    </span>
                  )}
                  <span className="font-display text-lg font-semibold text-ink-900">{d.cents !== null ? money((d.cents + aliveCents(l)) * l.qty) : "At checkout"}</span>
                </div>
                <AliveRow line={l} />
              </div>
            </li>
          );
        })}
      </ul>

      {gifts.length > 0 && (
        <p className="rounded-2xl bg-sun-100 p-3 text-sm font-semibold text-ink-800">
          Gift cards go on sale when real payments are switched on. We keep {gifts.length === 1 ? "yours" : "them"} in your bag until then{buyable.length ? ", and you can check out the rest now" : ""}.
        </p>
      )}

      {buyable.length > 0 && (
        <div className="plate p-4">
          <label className="flex items-center justify-between gap-3 whitespace-nowrap text-sm font-bold text-ink-700">
            Ship to
            <select value={country} onChange={(e) => setCountry(e.target.value)} className="field w-auto py-1.5">
              {SHIP_COUNTRIES.map((c) => <option key={c} value={c}>{regionName.of(c) ?? c}</option>)}
            </select>
          </label>
          <dl className="mt-3 space-y-1.5 text-[15px]">
            <div className="flex justify-between"><dt className="text-ink-600">Items</dt><dd className="font-bold">{money(sub)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-600">Shipping, once for the whole bag</dt><dd className="font-bold">{money(ship)}</dd></div>
            <div className="flex justify-between border-t border-dashed border-ink-900/20 pt-2 text-lg"><dt className="font-display font-semibold">Total</dt><dd className="font-display font-semibold">{money(sub + ship)}</dd></div>
          </dl>
          <p className="mt-1 text-xs font-semibold text-ink-500">Tax is added at checkout where it applies.</p>
          {err && <p className="mt-3 rounded-xl bg-coral-50 px-3 py-2 text-sm font-semibold text-coral-700">{err}</p>}
          <button type="button" onClick={checkout} disabled={busy} className="btn-brick mt-4 w-full py-3.5 text-lg">{busy ? "Getting your order ready…" : "Check out"}</button>
        </div>
      )}
    </div>
  );
}
