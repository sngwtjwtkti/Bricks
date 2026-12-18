"use client";
import { useState } from "react";
import { DEFAULT_FIGURE } from "@/lib/figure";
import { money } from "@/lib/pricing";
import { GIFT_AMOUNTS, GIFT_STYLES, type GiftStyle } from "@/lib/shop";
import { addToBag } from "./bag";
import { Hills } from "./brand";
import { LogoMark } from "./logo";
import { StillOrFlat } from "./shop-cards";

export function GiftCardArt({ cents, style, to, small = false }: { cents: number; style: GiftStyle; to?: string; small?: boolean }) {
  const s = GIFT_STYLES.find((x) => x.id === style) ?? GIFT_STYLES[0];
  return (
    <div className={`relative aspect-[1.6/1] w-full overflow-hidden rounded-[1.4rem] bg-gradient-to-b ${s.bg} ${s.ink} shadow-[0_16px_32px_-14px_rgba(120,72,20,0.55)]`}>
      <span className={`absolute rounded-full bg-sun-300 shadow-[0_0_0_10px_rgba(255,212,92,0.35)] ${small ? "right-3 top-3 h-6 w-6" : "right-6 top-5 h-14 w-14"}`} aria-hidden />
      <div className={`relative flex items-center gap-1.5 ${small ? "p-2.5" : "p-4"}`}>
        <LogoMark size={small ? 16 : 26} />
        <span className={`font-display font-extrabold tracking-[-0.04em] ${small ? "text-sm" : "text-xl"}`}>wishbrick</span>
      </div>
      {to && !small && <p className="relative -mt-2 px-4 text-sm font-bold opacity-90">For {to}</p>}
      <div className="absolute inset-x-0 bottom-0" aria-hidden><Hills tone={s.hills} className={small ? "h-8" : "h-20"} /></div>
      <span className={`absolute -rotate-3 rounded-lg bg-white font-display font-extrabold text-ink-900 shadow-[0_3px_0_rgba(0,0,0,0.18)] ${small ? "bottom-2 left-2 px-2 py-0.5 text-base" : "bottom-4 left-4 px-3 py-1 text-3xl"}`}>{money(cents).replace(".00", "")}</span>
      {!small && (
        <span className="absolute -bottom-2 right-5">
          <StillOrFlat spec={{ ...DEFAULT_FIGURE, name: "Gift", face: "laugh", torso: "red", print: "star", printColor: "yellow", hair: "beanie", hairColor: "red" }} size={96} />
        </span>
      )}
    </div>
  );
}

export default function GiftCardMaker() {
  const [cents, setCents] = useState<number>(5000);
  const [style, setStyle] = useState<GiftStyle>("stars");
  const [to, setTo] = useState("");
  const [email, setEmail] = useState("");
  const [from, setFrom] = useState("");
  const [message, setMessage] = useState("");
  const [added, setAdded] = useState(false);
  const valid = to.trim() && /\S+@\S+\.\S+/.test(email) && from.trim();

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
      <div className="md:order-2">
        <div className="mx-auto max-w-sm md:sticky md:top-24">
          <GiftCardArt cents={cents} style={style} to={to.trim() || undefined} />
          {message.trim() && <p className="mt-3 plate p-3 text-sm italic text-ink-700">“{message.trim()}”{from.trim() && <span className="mt-1 block not-italic font-bold">— {from.trim()}</span>}</p>}
        </div>
      </div>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          if (addToBag({ kind: "gift", cents, style, to: to.trim(), email: email.trim(), from: from.trim(), message: message.trim().slice(0, 240) })) setAdded(true);
        }}
      >
        <fieldset>
          <legend className="eyebrow text-ink-500">Amount</legend>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {GIFT_AMOUNTS.map((a) => (
              <button key={a} type="button" aria-pressed={cents === a} onClick={() => setCents(a)} className={`rounded-2xl border-2 py-3 font-display text-lg font-semibold ${cents === a ? "border-ink-900 bg-ink-900 text-white" : "border-transparent bg-white text-ink-900 shadow-[0_8px_20px_-12px_rgba(120,72,20,0.4)]"}`}>
                {money(a).replace(".00", "")}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="eyebrow text-ink-500">Card design</legend>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {GIFT_STYLES.map((s) => (
              <button key={s.id} type="button" aria-pressed={style === s.id} onClick={() => setStyle(s.id)} className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-1.5 text-xs font-bold ${style === s.id ? "border-ink-900" : "border-transparent"}`}>
                <span className={`h-10 w-full rounded-xl bg-gradient-to-b ${s.bg}`} />
                {s.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm font-bold text-ink-700">To<input className="field mt-1" value={to} onChange={(e) => setTo(e.target.value)} maxLength={40} placeholder="Their name" required /></label>
        <label className="block text-sm font-bold text-ink-700">Their email<input className="field mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} placeholder="We email the card to them" required /></label>
        <label className="block text-sm font-bold text-ink-700">From<input className="field mt-1" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={40} placeholder="Your name" required /></label>
        <label className="block text-sm font-bold text-ink-700">Message (optional)<textarea className="field mt-1 resize-none" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={240} placeholder="Happy birthday! Build anything you like." /></label>
        <button disabled={!valid} className="btn-brick w-full py-3.5 text-lg">Add {money(cents).replace(".00", "")} gift card to bag</button>
        {added && <p className="rounded-xl bg-mint-50 px-4 py-2 text-sm font-bold text-mint-700">Added. You can make another one or go to your bag.</p>}
        <p className="text-xs font-semibold text-ink-500">Works on any set, character or their own design.</p>
      </form>
    </div>
  );
}
