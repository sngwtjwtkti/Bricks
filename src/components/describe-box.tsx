"use client";
/** The describe box from the sketch: text, + (kit size and photo), mic (speak it) and send, with idea chips under it. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { KIT_PRICES, money } from "@/lib/pricing";
import { track } from "./analytics";
import { IconArrowUp, IconCamera, IconCheck, IconMic, IconPlus } from "./icons";

export const IDEAS = ["A castle with a dragon", "A soccer stadium", "A lighthouse on an island", "A birthday cake", "A friendly green dinosaur", "A pirate ship", "A tiny house with a garden", "A rocket and astronauts"];
type Tier = "small" | "medium" | "large";
const TIER_COLORS = { small: "bg-sun-300", medium: "bg-coral-400", large: "bg-wish-500" } as const;

type Rec = { start(): void; stop(): void; abort(): void; lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export default function DescribeBox({ autoFocus = false, initial = "", compact = false }: { autoFocus?: boolean; initial?: string; compact?: boolean }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState(initial);
  const [tier, setTier] = useState<Tier>("medium");
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const rec = useRef<Rec | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    queueMicrotask(() => setCanSpeak(!!(w.SpeechRecognition || w.webkitSpeechRecognition)));
    return () => rec.current?.abort();
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [prompt]);

  const speak = () => {
    if (listening) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!R) return;
    const r = new R();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    const before = prompt.trim();
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0].transcript).join(" ");
      setPrompt([before, said].filter(Boolean).join(" ").slice(0, 500));
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (prompt.trim().length < 3 || busy) return;
    setErr(null);
    setBusy(true);
    const res = await fetch("/api/designs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt, tier }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.error?.message ?? "Something went wrong.");
      setBusy(false);
      return;
    }
    track("design_started", { tier });
    if (data.design) {
      try {
        sessionStorage.setItem(`wb:design:${data.id}`, JSON.stringify(data.design));
      } catch {
        /* storage full or blocked */
      }
    }
    router.push(`/d/${data.id}`);
  };

  const round = "grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 transition";
  return (
    <form onSubmit={submit} className="w-full">
      <div className="relative rounded-[1.6rem] border-2 border-ink-100 bg-white p-2.5 shadow-[0_6px_0_var(--color-ink-100)] focus-within:border-wish-300">
        <label htmlFor="describe" className="sr-only">Describe what you want to build</label>
        <textarea
          id="describe"
          ref={box}
          value={prompt}
          autoFocus={autoFocus}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={compact ? 2 : 3}
          maxLength={500}
          placeholder="Describe anything you want to build…"
          className="block w-full resize-none bg-transparent px-2.5 pt-1.5 text-[17px] font-semibold leading-snug text-ink-900 outline-none placeholder:font-semibold placeholder:text-ink-400"
        />
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="More options" className={`${round} ${menu ? "rotate-45 border-ink-900 bg-ink-900 text-white" : "border-ink-100 bg-ink-50 text-ink-700 hover:border-ink-200"}`}>
            <IconPlus size={20} />
          </button>
          {canSpeak && (
            <button type="button" onClick={speak} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Say it instead of typing"} className={`${round} ${listening ? "animate-pulse border-coral-500 bg-coral-500 text-white" : "border-ink-100 bg-ink-50 text-ink-700 hover:border-ink-200"}`}>
              <IconMic size={20} />
            </button>
          )}
          <span className="ml-1 truncate text-xs font-bold text-ink-400">
            {KIT_PRICES[tier].label} · {money(KIT_PRICES[tier].cents).replace(".00", "")}
          </span>
          <button disabled={busy || prompt.trim().length < 3} aria-label="Design it" className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coral-500 text-white shadow-[0_3px_0_var(--color-coral-700)] transition hover:bg-coral-600 disabled:bg-ink-200 disabled:shadow-[0_3px_0_var(--color-ink-300)]">
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <IconArrowUp size={22} />}
          </button>
        </div>
        {menu && (
          <div className="mt-3 rounded-2xl bg-ink-50 p-3">
            <p className="text-xs font-extrabold uppercase tracking-wide text-ink-500">Kit size</p>
            <div role="radiogroup" aria-label="Kit size" className="mt-2 grid grid-cols-3 gap-1.5">
              {(["small", "medium", "large"] as const).map((t) => (
                <button type="button" role="radio" aria-checked={tier === t} key={t} onClick={() => setTier(t)} className={`flex flex-col items-start rounded-xl border-2 px-2.5 py-2 text-left text-sm font-bold ${tier === t ? "border-ink-900 bg-white" : "border-transparent bg-white/60 text-ink-600"}`}>
                  <span className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-[3px] ${TIER_COLORS[t]}`} />{KIT_PRICES[t].label.replace(" kit", "")}{tier === t && <IconCheck size={14} />}</span>
                  <span className="text-xs font-semibold text-ink-500">up to {KIT_PRICES[t].maxPieces} pcs</span>
                </button>
              ))}
            </div>
            <Link href="/figure?tab=photo" className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-800 hover:text-wish-700">
              <IconCamera size={18} /> Make a figure from a photo
            </Link>
          </div>
        )}
      </div>
      {err && <p className="mt-3 rounded-xl bg-coral-50 px-4 py-2 text-sm font-semibold text-coral-700">{err}</p>}
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {IDEAS.map((i) => (
          <button type="button" key={i} onClick={() => { setPrompt(i); box.current?.focus(); }} className="chip shrink-0 whitespace-nowrap text-sm text-ink-600 hover:border-wish-300 hover:text-wish-700">
            {i}
          </button>
        ))}
      </div>
    </form>
  );
}
