"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COLORS, COLOR_NAMES } from "@/lib/engine/catalog";
import { ACCESSORIES, DEFAULT_FIGURE, FACES, FIGURE_PRICE_CENTS, HAIR_STYLES, PRINTS, SKIN_TONES, type FigureSpec } from "@/lib/figure";
import { FIGURE_PRESETS } from "@/lib/figure-presets";
import { money, SHIP_COUNTRIES, shippingFor } from "@/lib/pricing";
import FigurePreview from "./figure-preview";
import { track } from "./analytics";

type Tab = "build" | "photo" | "characters";
type Part = "hair" | "skin" | "torso" | "legs";

const SOLID = COLOR_NAMES.filter((c) => !c.startsWith("trans"));
const rgbOf = (c: string) => (COLORS as Record<string, { rgb: readonly number[] }>)[c].rgb;

/** The catalog colour nearest to a sampled pixel colour (simple RGB distance, weighted for the eye). */
function nearest(rgb: [number, number, number], pool: readonly string[]): string {
  let best = pool[0], bd = Infinity;
  for (const c of pool) {
    const [r, g, b] = rgbOf(c);
    const d = 2 * (r - rgb[0]) ** 2 + 4 * (g - rgb[1]) ** 2 + 3 * (b - rgb[2]) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export default function FigureBuilder() {
  const router = useRouter();
  const [spec, setSpec] = useState<FigureSpec>(DEFAULT_FIGURE);
  const [tab, setTab] = useState<Tab>("build");
  const [country, setCountry] = useState("US");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof FigureSpec>(k: K, v: FigureSpec[K]) => setSpec((s) => ({ ...s, [k]: v }));

  const order = async () => {
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch("/api/figures", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ figure: spec }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Something went wrong.");
      track("figure_saved", { source: spec.source });
      const co = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ designId: data.id, country }) });
      const cd = await co.json();
      if (!co.ok) {
        // saved but checkout is off or failed: show the figure's page so nothing is lost
        router.push(`/d/${data.id}`);
        return;
      }
      // Stripe's page, or the demo checkout page when Stripe isn't set up
      if (String(cd.url).startsWith("/")) router.push(cd.url);
      else window.location.assign(cd.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <div className="flex flex-wrap gap-2">
          {([["build", "Build it"], ["photo", "From a photo"], ["characters", "Characters"]] as [Tab, string][]).map(([t, label]) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`btn-ghost px-4 py-2 text-[15px] ${tab === t ? "border-wish-500 bg-wish-50 text-wish-700" : ""}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-6">
          {tab === "build" && <BuildPanel spec={spec} set={set} />}
          {tab === "photo" && <PhotoPanel spec={spec} onMatch={(m) => setSpec((s) => ({ ...s, ...m, source: "photo" }))} done={() => setTab("build")} />}
          {tab === "characters" && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {FIGURE_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => { setSpec(p.spec); setTab("build"); }} className="plate flex flex-col items-center p-3 text-left hover:border-wish-300">
                  <FigurePreview spec={p.spec} size={110} />
                  <span className="mt-2 w-full font-bold text-ink-900">{p.spec.name}</span>
                  <span className="w-full text-xs text-ink-500">{p.group}</span>
                  <span className="mt-1 w-full text-xs text-ink-600">{p.blurb}</span>
                </button>
              ))}
              <p className="col-span-full text-sm text-ink-500">
                These characters come from old books and legends that anyone may use, drawn our own way, plus our own Wishbrick characters. We don't make figures of film, game, comic or sports characters, because those need a licence.
              </p>
            </div>
          )}
        </div>
      </div>

      <aside className="plate studs-top h-fit p-5 [--stud-color:var(--color-ink-100)] lg:sticky lg:top-24">
        <div className="flex justify-center rounded-2xl bg-ink-50 py-4">
          <FigurePreview spec={spec} size={220} />
        </div>
        <label className="mt-4 block text-sm font-bold text-ink-700">
          Name on the plate
          <input className="field mt-1 w-full" maxLength={24} value={spec.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="mt-3 block text-sm font-bold text-ink-700">
          Ship to
          <select className="field mt-1 w-full" value={country} onChange={(e) => setCountry(e.target.value)}>
            {SHIP_COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <p className="mt-4 text-ink-700">
          <span className="text-2xl font-semibold text-ink-900">{money(FIGURE_PRICE_CENTS)}</span> + {money(shippingFor(country))} shipping
        </p>
        <button type="button" disabled={busy || !spec.name.trim()} onClick={order} className="btn-brick btn-blue mt-3 w-full py-3">
          {busy ? "Saving your figure..." : "Order this figure"}
        </button>
        {err && <p className="mt-3 text-sm font-semibold text-coral-700">{err}</p>}
        <p className="mt-3 text-xs text-ink-500">Printed to order and checked by our team before it goes to print. Compatible with major brick brands.</p>
      </aside>
    </div>
  );
}

function Swatches({ value, pool, onPick, label }: { value: string; pool: readonly string[]; onPick: (c: string) => void; label: string }) {
  return (
    <div>
      <p className="text-sm font-bold text-ink-700">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {pool.map((c) => {
          const [r, g, b] = rgbOf(c);
          return <button key={c} type="button" title={c} aria-label={c} onClick={() => onPick(c)} className={`h-7 w-7 rounded-lg border-2 ${value === c ? "border-ink-900 ring-2 ring-wish-400" : "border-ink-100"}`} style={{ background: `rgb(${r},${g},${b})` }} />;
        })}
      </div>
    </div>
  );
}

function Choice<T extends string>({ value, options, onPick, label }: { value: T; options: readonly T[]; onPick: (v: T) => void; label: string }) {
  return (
    <div>
      <p className="text-sm font-bold text-ink-700">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => onPick(o)} className={`chip text-sm ${value === o ? "border-wish-500 bg-wish-50 text-wish-700" : "text-ink-600"}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}

function BuildPanel({ spec, set }: { spec: FigureSpec; set: <K extends keyof FigureSpec>(k: K, v: FigureSpec[K]) => void }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Swatches label="Skin" value={spec.skin} pool={SKIN_TONES} onPick={(c) => set("skin", c)} />
      <Choice label="Face" value={spec.face} options={FACES} onPick={(v) => set("face", v)} />
      <Choice label="Hair or hat" value={spec.hair} options={HAIR_STYLES} onPick={(v) => set("hair", v)} />
      <Swatches label="Hair or hat colour" value={spec.hairColor} pool={SOLID} onPick={(c) => set("hairColor", c)} />
      <div className="flex flex-wrap gap-4 text-sm font-bold text-ink-700 sm:col-span-2">
        {(["glasses", "beard", "freckles"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={spec[k]} onChange={(e) => set(k, e.target.checked)} /> {k[0].toUpperCase() + k.slice(1)}</label>
        ))}
      </div>
      <Swatches label="Top" value={spec.torso} pool={SOLID} onPick={(c) => set("torso", c)} />
      <Choice label="Print on the top" value={spec.print} options={PRINTS} onPick={(v) => set("print", v)} />
      <Swatches label="Print colour" value={spec.printColor} pool={SOLID} onPick={(c) => set("printColor", c)} />
      {spec.print === "initial" && (
        <label className="block text-sm font-bold text-ink-700">
          Letter
          <input className="field mt-1 w-20" maxLength={1} value={spec.initial ?? ""} onChange={(e) => set("initial", e.target.value.replace(/[^a-z0-9]/gi, ""))} />
        </label>
      )}
      <Swatches label="Legs" value={spec.legs} pool={SOLID} onPick={(c) => set("legs", c)} />
      <Choice label="Holding" value={spec.accessory} options={ACCESSORIES} onPick={(v) => set("accessory", v)} />
      <div>
        <p className="text-sm font-bold text-ink-700">Cape</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => set("cape", null)} className={`chip text-sm ${spec.cape === null ? "border-wish-500 bg-wish-50 text-wish-700" : "text-ink-600"}`}>none</button>
          {["red", "dark red", "black", "dark blue", "dark purple", "dark green", "white"].map((c) => {
            const [r, g, b] = rgbOf(c);
            return <button key={c} type="button" aria-label={`${c} cape`} onClick={() => set("cape", c)} className={`h-7 w-7 rounded-lg border-2 ${spec.cape === c ? "border-ink-900 ring-2 ring-wish-400" : "border-ink-100"}`} style={{ background: `rgb(${r},${g},${b})` }} />;
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Photo matching happens only in this browser tab: the photo is drawn on a canvas, colours are read
 * from it, and nothing is uploaded or stored. Closing the tab or choosing another photo forgets it.
 */
function PhotoPanel({ spec, onMatch, done }: { spec: FigureSpec; onMatch: (m: Partial<FigureSpec>) => void; done: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [part, setPart] = useState<Part>("hair");
  const urlRef = useRef<string | null>(null);

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const sample = (x: number, y: number): [number, number, number] => {
    const ctx = canvas.current!.getContext("2d")!;
    const r = 4;
    const d = ctx.getImageData(Math.max(0, x - r), Math.max(0, y - r), r * 2, r * 2).data;
    let R = 0, G = 0, B = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++; }
    return [R / n, G / n, B / n];
  };
  const apply = (p: Part, rgb: [number, number, number]) => {
    if (p === "skin") onMatch({ skin: nearest(rgb, SKIN_TONES.filter((s) => s !== "yellow")) });
    if (p === "hair") onMatch({ hairColor: nearest(rgb, SOLID) });
    if (p === "torso") onMatch({ torso: nearest(rgb, SOLID) });
    if (p === "legs") onMatch({ legs: nearest(rgb, SOLID) });
  };

  const load = (file: File) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    const img = new Image();
    img.onload = () => {
      const c = canvas.current!;
      const scale = Math.min(1, 420 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      setLoaded(true);
      // first guess for a head-and-shoulders photo: hair at the top, face in the middle, top below
      apply("hair", sample(c.width / 2, c.height * 0.1));
      apply("skin", sample(c.width / 2, c.height * 0.36));
      apply("torso", sample(c.width / 2, c.height * 0.85));
    };
    img.src = url;
  };

  return (
    <div>
      <p className="text-ink-700">Choose a photo of yourself (or anyone who said yes). We pick the closest colours for skin, hair, top and legs, and you finish the look in Build it.</p>
      <p className="mt-2 rounded-xl bg-mint-50 p-3 text-sm font-semibold text-mint-700">
        Your photo stays on your device. It is read in this browser tab only, it is never uploaded or saved, and it is gone when you leave the page.
      </p>
      <input type="file" accept="image/*" className="mt-4 block text-sm" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
      <div className={loaded ? "mt-4" : "hidden"}>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="font-bold text-ink-700">Tap the photo to pick:</span>
          {(["hair", "skin", "torso", "legs"] as Part[]).map((p) => (
            <button key={p} type="button" onClick={() => setPart(p)} className={`chip ${part === p ? "border-wish-500 bg-wish-50 text-wish-700" : "text-ink-600"}`}>{p === "torso" ? "top" : p}</button>
          ))}
        </div>
        <canvas
          ref={canvas}
          className="mt-3 max-w-full cursor-crosshair rounded-2xl border-2 border-ink-100"
          onClick={(e) => {
            const c = canvas.current!;
            const rect = c.getBoundingClientRect();
            apply(part, sample(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height));
          }}
        />
        <p className="mt-2 text-sm text-ink-500">Matched: skin {spec.skin}, hair {spec.hairColor}, top {spec.torso}, legs {spec.legs}.</p>
        <button type="button" onClick={done} className="btn-brick btn-mint mt-3 px-5 py-2">Finish the look</button>
      </div>
    </div>
  );
}
