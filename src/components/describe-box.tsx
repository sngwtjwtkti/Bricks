"use client";
/**
 * The describe box from the sketch: text, + (kit size and photo), mic (speak it) and send, with idea chips under it.
 * A photo is read on the phone (what it is and its colours) and turned into words for the designer; it is never uploaded.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { KIT_PRICES, money } from "@/lib/pricing";
import { track } from "./analytics";
import { IconArrowUp, IconCamera, IconCheck, IconClose, IconMic, IconPlus } from "./icons";
import { photoPrompt, photoSubject, type PhotoHints } from "@/lib/life/intent";

export const IDEAS = ["A castle with a dragon", "A soccer stadium", "A lighthouse on an island", "A birthday cake", "A friendly green dinosaur", "A pirate ship", "A tiny house with a garden", "A rocket and astronauts"];
type Tier = "small" | "medium" | "large";
const TIER_COLORS = { small: "bg-sun-400", medium: "bg-coral-500", large: "bg-wish-500" } as const;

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
  const [photo, setPhoto] = useState<{ url: string; hints: PhotoHints | null } | null>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const words = photo?.hints ? photoPrompt(prompt, photo.hints) : prompt;

  const pickPhoto = async (f: File | undefined) => {
    if (!f) return;
    setMenu(false);
    setErr(null);
    const url = URL.createObjectURL(f);
    setPhoto({ url, hints: null });
    try {
      const { readPhoto } = await import("@/lib/life/photo-read");
      const hints = await readPhoto(f);
      setPhoto({ url, hints });
      track("design_photo_read", { found: hints.labels.length > 0 });
    } catch {
      setPhoto(null);
      setErr("That picture couldn't be read. Try a JPEG or PNG photo.");
    }
  };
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
    if (words.trim().length < 3 || busy || (photo && !photo.hints)) return;
    setErr(null);
    setBusy(true);
    const res = await fetch("/api/designs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: words.slice(0, 500), tier }) });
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

  const round = "grid h-10 w-10 shrink-0 place-items-center rounded-full transition";
  return (
    <form onSubmit={submit} className="w-full">
      <div className="relative rounded-[1.75rem] bg-white p-2.5 shadow-[0_2px_0_rgba(22,26,48,0.06),0_16px_36px_-14px_rgba(120,72,20,0.35)] ring-1 ring-ink-900/5 transition focus-within:ring-4 focus-within:ring-wish-200">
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
          placeholder="A dragon who is scared of mice…"
          className="block w-full resize-none bg-transparent px-2.5 pt-1.5 text-[18px] font-semibold leading-snug text-ink-900 outline-none placeholder:font-medium placeholder:text-ink-400"
        />
        {photo && (
          <div className="mx-1 mt-1 flex items-center gap-2 rounded-2xl bg-cream p-1.5 pr-2">
            <img src={photo.url} alt="Your photo" className="h-10 w-10 rounded-xl object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-700">
              {!photo.hints ? "Reading your photo…" : `From your photo: ${photoSubject(photo.hints) ?? "its colours"}${photo.hints.colors?.length ? ` · ${photo.hints.colors.join(", ")}` : ""}`}
            </span>
            <button type="button" aria-label="Remove the photo" onClick={() => { URL.revokeObjectURL(photo.url); setPhoto(null); }} className="grid h-7 w-7 place-items-center rounded-full text-ink-500 hover:bg-white">
              <IconClose size={16} />
            </button>
          </div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="More options" className={`${round} ${menu ? "rotate-45 bg-ink-900 text-white" : "bg-cream text-ink-800 hover:bg-clay-100"}`}>
            <IconPlus size={20} />
          </button>
          {canSpeak && (
            <button type="button" onClick={speak} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Say it instead of typing"} className={`${round} ${listening ? "animate-pulse bg-coral-500 text-white" : "bg-cream text-ink-800 hover:bg-clay-100"}`}>
              <IconMic size={20} />
            </button>
          )}
          <span className="ml-1 truncate text-xs font-bold text-ink-400">
            {KIT_PRICES[tier].label} · {money(KIT_PRICES[tier].cents).replace(".00", "")}
          </span>
          <button disabled={busy || words.trim().length < 3 || (!!photo && !photo.hints)} aria-label="Design it" className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coral-500 text-white shadow-[0_3px_0_var(--color-coral-700)] transition hover:bg-coral-400 active:translate-y-0.5 disabled:bg-ink-200 disabled:shadow-[0_3px_0_var(--color-ink-300)]">
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <IconArrowUp size={22} />}
          </button>
        </div>
        {menu && (
          <div className="mt-3 rounded-[1.25rem] bg-cream p-3">
            <p className="eyebrow text-ink-500">Kit size</p>
            <div role="radiogroup" aria-label="Kit size" className="mt-2 grid grid-cols-3 gap-1.5">
              {(["small", "medium", "large"] as const).map((t) => (
                <button type="button" role="radio" aria-checked={tier === t} key={t} onClick={() => setTier(t)} className={`flex flex-col items-start rounded-xl border-2 px-2.5 py-2 text-left text-sm font-bold ${tier === t ? "border-ink-900 bg-white" : "border-transparent bg-white/70 text-ink-600"}`}>
                  <span className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-[3px] ${TIER_COLORS[t]}`} />{KIT_PRICES[t].label.replace(" kit", "")}{tier === t && <IconCheck size={14} />}</span>
                  <span className="text-xs font-semibold text-ink-500">up to {KIT_PRICES[t].maxPieces} pcs</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => fileIn.current?.click()} className="mt-3 flex w-full items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-left text-sm font-bold text-ink-800 hover:text-coral-600">
              <IconCamera size={18} /> Build it from a photo
            </button>
            <Link href="/figure?tab=photo" className="mt-2 flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-800 hover:text-coral-600">
              <IconCamera size={18} /> Make a figure from a photo
            </Link>
          </div>
        )}
      </div>
      <input ref={fileIn} type="file" accept="image/*" className="hidden" onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      {err && <p className="mt-3 rounded-xl bg-coral-50 px-4 py-2 text-sm font-semibold text-coral-700">{err}</p>}
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {IDEAS.map((i) => (
          <button type="button" key={i} onClick={() => { setPrompt(i); box.current?.focus(); }} className="chip shrink-0 whitespace-nowrap text-sm text-ink-700 hover:border-ink-900 hover:bg-sun-100">
            {i}
          </button>
        ))}
      </div>
    </form>
  );
}
