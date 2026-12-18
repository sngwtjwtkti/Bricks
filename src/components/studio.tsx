"use client";
import { isAlive } from "@/lib/kit/check";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { drawingToSvg, renderModel } from "@/lib/engine/render";
import { hexOf } from "@/lib/engine/catalog";
import { extraParts } from "@/lib/engine/extras";
import type { Model, PartLine } from "@/lib/engine/build";
import { KIT_PRICES, lifeAddOnCents, money, quote, SHIP_REGIONS } from "@/lib/pricing";
import { planLife } from "@/lib/life/plan";
import { track } from "./analytics";

const BrickViewer = dynamic(() => import("./brick-viewer"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-ink-400">Loading 3D view…</div> });

interface VersionInfo {
  version: number;
  instruction: string | null;
  pieceCount: number;
  createdAt: string;
  notes: string[];
}

export interface DesignData {
  id: string;
  title: string;
  prompt: string;
  tier: "small" | "medium" | "large";
  status: "queued" | "running" | "ready" | "failed" | "blocked";
  error: string | null;
  version: number;
  shownVersion: number | null;
  visibility: "private" | "unlisted" | "public";
  pieceCount: number | null;
  summary: string | null;
  notes: string[];
  engine: string | null;
  stability: Model["report"] | null;
  overBudget: boolean;
  model?: Model;
  parts?: PartLine[];
  canEdit: boolean;
  versions: VersionInfo[];
  /** Kept in the browser only (demo mode with no database): changes, files and checkout are off. */
  local?: boolean;
}

type Tab = "order" | "steps" | "parts" | "alive" | "edit" | "files";

const COUNTRIES: { code: string; label: string }[] = [
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "DE", label: "Germany" },
  { code: "FR", label: "France" },
  { code: "NL", label: "Netherlands" },
  { code: "ES", label: "Spain" },
  { code: "IT", label: "Italy" },
  { code: "IE", label: "Ireland" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "IL", label: "Israel" },
  { code: "JP", label: "Japan" },
];

export default function Studio({ initial, signedIn, email }: { initial: DesignData; signedIn: boolean; email: string | null }) {
  const [d, setD] = useState<DesignData>(initial);
  const [tab, setTab] = useState<Tab>("order");
  const [viewVersion, setViewVersion] = useState<number | null>(null);
  const busy = d.status === "queued" || d.status === "running";

  const load = useCallback(
    async (v?: number | null) => {
      if (d.local) return;
      const res = await fetch(`/api/designs/${d.id}?model=1${v ? `&v=${v}` : ""}`, { cache: "no-store" });
      if (res.ok) setD(await res.json());
    },
    [d.id, d.local],
  );

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => load(null), 2000);
    return () => clearInterval(t);
  }, [busy, load]);

  useEffect(() => {
    if (!busy && d.status === "ready") track("design_ready", { pieces: d.pieceCount, engine: d.engine });
  }, [busy, d.status]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[1fr_420px]">
      <section className="plate flex min-h-[420px] flex-col overflow-hidden bg-gradient-to-b from-white to-wish-50/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink-100 px-5 py-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink-900">{d.title}</h1>
            <p className="text-sm text-ink-500">“{d.prompt}”</p>
          </div>
          {d.versions.length > 1 && (
            <select
              className="field w-auto px-2 py-1 text-sm font-semibold"
              value={viewVersion ?? d.version}
              onChange={(e) => {
                const v = Number(e.target.value);
                setViewVersion(v === d.version ? null : v);
                load(v === d.version ? null : v);
              }}
            >
              {d.versions.map((v) => (
                <option key={v.version} value={v.version}>
                  Version {v.version}
                  {v.version === d.version ? " (latest)" : ""}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="relative min-h-[380px] flex-1">
          {d.model && d.model.elements.length > 0 ? (
            <ModelArea key={`${d.id}-${d.shownVersion ?? d.version}`} d={d} tab={tab} />
          ) : (
            <Waiting status={d.status} error={d.error} />
          )}
          {busy && d.model && (
            <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-wish-600 px-4 py-1.5 text-sm font-bold text-white shadow-[0_3px_0_var(--color-wish-800)]">Working on your change…</div>
          )}
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        {d.status === "ready" || d.model ? (
          <>
            <Facts d={d} />
            <nav className="grid grid-cols-6 gap-1.5 text-sm font-bold">
              {(["order", "steps", "parts", "alive", "edit", "files"] as Tab[]).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={`rounded-xl border-2 px-2 py-2 capitalize transition ${tab === t ? "border-wish-600 bg-wish-600 text-white shadow-[0_3px_0_var(--color-wish-800)]" : "border-ink-100 bg-white text-ink-600 shadow-[0_3px_0_var(--color-ink-100)] hover:border-wish-300"}`}>
                  {t === "edit" ? "Change" : t}
                </button>
              ))}
            </nav>
            {d.local && (
              <p className="rounded-xl border-2 border-sun-300 bg-sun-50 px-3 py-2 text-sm text-ink-700">
                Preview only: this site has no database connected yet, so this design isn't saved. Ordering, changes and downloads work once the database key is set.
              </p>
            )}
            <div className="plate p-4">
              {tab === "order" && <OrderPanel d={d} signedIn={signedIn} email={email} />}
              {tab === "steps" && <StepsInfo />}
              {tab === "parts" && <PartsTable parts={d.parts ?? []} />}
              {tab === "alive" && <LifePanel d={d} />}
              {tab === "edit" && <EditPanel d={d} busy={busy} onStarted={() => { setViewVersion(null); setD({ ...d, status: "queued" }); }} />}
              {tab === "files" && <Files d={d} />}
            </div>
          </>
        ) : (
          <div className="plate p-5 text-ink-600">
            <p className="font-medium text-ink-900">What happens now</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              <li>We plan the shape and colours from your words.</li>
              <li>The builder picks real parts and checks that everything holds together.</li>
              <li>You get a 3D model, a parts list and step-by-step instructions.</li>
            </ol>
          </div>
        )}
      </aside>
    </div>
  );
}

function Waiting({ status, error }: { status: DesignData["status"]; error: string | null }) {
  if (status === "failed" || status === "blocked")
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <p className="text-lg font-semibold text-ink-900">We couldn't design this one.</p>
          <p className="mt-1 text-ink-600">{error ?? "Please try different words."}</p>
          <Link href="/" className="btn-brick btn-blue mt-4 px-5 py-2">Try another idea</Link>
        </div>
      </div>
    );
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div>
        <div className="mx-auto mb-4 flex h-16 w-16 animate-bounce items-end justify-center gap-1">
          <span className="h-6 w-5 rounded-md bg-coral-500 shadow-[inset_0_-3px_0_rgba(0,0,0,0.18)]" />
          <span className="h-10 w-5 rounded-md bg-sun-400 shadow-[inset_0_-3px_0_rgba(0,0,0,0.18)]" />
          <span className="h-8 w-5 rounded-md bg-wish-600 shadow-[inset_0_-3px_0_rgba(0,0,0,0.18)]" />
        </div>
        <p className="text-lg font-semibold text-ink-900">Designing your model…</p>
        <p className="mt-1 text-sm text-ink-500">This usually takes under a minute. You can leave this page open.</p>
      </div>
    </div>
  );
}

function ModelArea({ d, tab }: { d: DesignData; tab: Tab }) {
  const model = d.model!;
  const [step, setStep] = useState(model.steps.length);
  const showSteps = tab === "steps";
  const { visible, highlight, visibleExtras, highlightExtras } = useMemo(() => {
    if (!showSteps) return { visible: null, highlight: null, visibleExtras: null, highlightExtras: null };
    const sx = model.stepExtras;
    return {
      visible: model.steps.slice(0, step).flat(),
      highlight: model.steps[step - 1] ?? [],
      visibleExtras: sx ? sx.slice(0, step).flat() : null,
      highlightExtras: sx ? sx[step - 1] ?? [] : null,
    };
  }, [showSteps, step, model]);
  const newParts = useMemo(() => {
    if (!showSteps) return [];
    const m = new Map<string, { name: string; color: string; qty: number }>();
    for (const i of model.steps[step - 1] ?? []) {
      const e = model.elements[i];
      const k = `${e.part}|${e.color}`;
      const cur = m.get(k) ?? { name: e.name, color: e.color, qty: 0 };
      cur.qty++;
      m.set(k, cur);
    }
    for (const i of model.stepExtras?.[step - 1] ?? []) {
      const ex = model.extras?.[i];
      if (!ex) continue;
      for (const p of extraParts(ex)) {
        const k = `${p.part}|${p.color}`;
        const cur = m.get(k) ?? { name: p.name, color: p.color, qty: 0 };
        cur.qty += p.qty;
        m.set(k, cur);
      }
    }
    return [...m.values()];
  }, [showSteps, step, model]);

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="min-h-0 flex-1">
        <ViewerBoundary fallback={<FlatView model={model} visible={visible} highlight={highlight} />}>
          <BrickViewer elements={model.elements} baseplate={model.baseplate} extras={model.extras} visible={visible} highlight={highlight} visibleExtras={visibleExtras} highlightExtras={highlightExtras} autoRotate={!showSteps} />
        </ViewerBoundary>
      </div>
      {showSteps && (
        <div className="border-t-2 border-ink-100 bg-white/95 px-4 py-3">
          <div className="flex items-center gap-3">
            <button className="btn-ghost px-3 py-1" onClick={() => setStep(Math.max(1, step - 1))} disabled={step <= 1}>‹</button>
            <input type="range" min={1} max={model.steps.length} value={step} onChange={(e) => setStep(Number(e.target.value))} className="flex-1 accent-wish-600" />
            <button className="btn-ghost px-3 py-1" onClick={() => setStep(Math.min(model.steps.length, step + 1))} disabled={step >= model.steps.length}>›</button>
            <span className="w-28 text-right text-sm font-medium">Step {step} of {model.steps.length}</span>
          </div>
          {model.stepLabels?.[step - 1] && <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-wish-700">{model.stepLabels[step - 1]}</p>}
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {newParts.map((p) => (
              <span key={p.name + p.color} className="flex items-center gap-1 rounded-full bg-ink-100 px-2 py-1">
                <span className="h-3 w-3 rounded-sm border border-black/20" style={{ background: hexOf(p.color) }} />
                {p.qty}× {p.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Facts({ d }: { d: DesignData }) {
  const ok = d.stability?.ok;
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      <Fact label="Pieces" value={d.pieceCount ?? "-"} />
      <Fact label="Steps" value={d.model?.steps.length ?? "-"} />
      <Fact label="Holds together" value={ok ? "Yes" : ok === false ? "Check" : "-"} tone={ok === false ? "warn" : undefined} />
      {d.notes.length > 0 && <p className="col-span-3 text-left text-xs text-ink-500">{d.notes.join(" ")}</p>}
    </div>
  );
}

function Fact({ label, value, tone }: { label: string; value: string | number; tone?: "warn" }) {
  return (
    <div className={`rounded-2xl border-2 px-2 py-3 ${tone === "warn" ? "border-sun-300 bg-sun-50 shadow-[0_3px_0_var(--color-sun-300)]" : "border-ink-100 bg-white shadow-[0_3px_0_var(--color-ink-100)]"}`}>
      <div className="font-display text-2xl font-semibold text-ink-900">{value}</div>
      <div className="text-xs text-ink-500">{label}</div>
    </div>
  );
}

function OrderPanel({ d, signedIn, email }: { d: DesignData; signedIn: boolean; email: string | null }) {
  const [country, setCountry] = useState("US");
  const [mail, setMail] = useState(email ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const [alive, setAlive] = useState(false);
  const life = useMemo(() => (d.model ? planLife(d.model, d.prompt) : null), [d.model, d.prompt]);
  const canLive = !!life && isAlive(life);
  const lifeCents = canLive ? lifeAddOnCents(life.electronicsUsd) : 0;
  const q = d.pieceCount ? quote(d.pieceCount, country, alive && canLive ? lifeCents : 0) : null;
  if (!q)
    return <p className="text-sm text-ink-600">This design has {d.pieceCount} pieces, more than our largest kit ({KIT_PRICES.large.maxPieces}). Use the Change tab to ask for a smaller version.</p>;
  const order = async () => {
    setErr(null);
    setGoing(true);
    track("checkout_started", { tier: q.tier, country, alive: alive && canLive });
    const res = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ designId: d.id, version: d.shownVersion ?? d.version, country, email: mail || undefined, alive: alive && canLive }) });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error?.message ?? "Checkout failed.");
      setGoing(false);
      return;
    }
    window.location.assign(data.url);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <span className="font-semibold text-ink-900">{KIT_PRICES[q.tier].label}</span>
        <span className="font-display text-3xl font-semibold">{money(q.kitCents)}</span>
      </div>
      <p className="text-sm text-ink-600">All {d.pieceCount} pieces in a box with a printed instruction booklet.</p>
      {canLive && (
        <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 text-sm transition ${alive ? "border-sun-400 bg-sun-50 shadow-[0_3px_0_var(--color-sun-300)]" : "border-ink-100 bg-white shadow-[0_3px_0_var(--color-ink-100)] hover:border-sun-300"}`}>
          <input type="checkbox" checked={alive} onChange={(e) => setAlive(e.target.checked)} className="mt-1 h-4 w-4 accent-wish-600" />
          <span>
            <span className="font-bold text-ink-900">Make it alive (+{money(lifeCents)})</span>
            <br />
            <span className="text-ink-600">{life.nodes.length} electronic parts, tested and loaded with this set&apos;s code. {life.mode === "game" ? "Play it from your phone." : "Your phone runs the show."} See the Alive tab for what&apos;s inside.</span>
          </span>
        </label>
      )}
      <label className="block text-sm">
        <span className="text-ink-600">Ship to</span>
        <select value={country} onChange={(e) => setCountry(e.target.value)} className="field mt-1">
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
      </label>
      {!signedIn && (
        <label className="block text-sm">
          <span className="text-ink-600">Email for order updates</span>
          <input type="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder="you@example.com" className="field mt-1" />
        </label>
      )}
      <div className="space-y-1 border-t border-ink-100 pt-3 text-sm">
        <Row k="Kit" v={money(q.kitCents)} />
        {q.lifeCents > 0 && <Row k="Make it alive" v={money(q.lifeCents)} />}
        <Row k="Shipping" v={money(q.shippingCents)} />
        <Row k="Total" v={money(q.totalCents)} bold />
        <p className="text-xs text-ink-400">{q.taxNote}</p>
      </div>
      {err && <p className="rounded-xl bg-coral-50 px-3 py-2 text-sm font-semibold text-coral-700">{err}</p>}
      <button onClick={order} disabled={going || d.status !== "ready"} className="btn-brick w-full px-5 py-3 text-lg">
        {going ? "Opening checkout…" : `Order this ${q.lifeCents ? "living kit" : "kit"} for ${money(q.totalCents)}`}
      </button>
      <p className="text-xs text-ink-500">We check every design by hand before it's packed. Ships in about 1 to 2 weeks.</p>
    </div>
  );
}

const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className={`flex justify-between ${bold ? "font-semibold text-ink-900" : "text-ink-600"}`}>
    <span>{k}</span>
    <span>{v}</span>
  </div>
);

function StepsInfo() {
  return <p className="text-sm text-ink-600">Use the slider under the model to go through the build step by step. The new parts for each step are shown in colour; the booklet PDF has the same steps.</p>;
}

function PartsTable({ parts }: { parts: PartLine[] }) {
  const total = parts.reduce((n, p) => n + p.qty, 0);
  return (
    <div>
      <p className="mb-2 text-sm text-ink-600">{parts.length} kinds of part, {total} pieces in all.</p>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full text-sm">
          <tbody>
            {parts.map((p) => (
              <tr key={p.part + p.color} className="border-b border-ink-100">
                <td className="py-1.5 pr-2">
                  <span className="inline-block h-4 w-4 rounded border border-black/20 align-middle" style={{ background: hexOf(p.color) }} />
                </td>
                <td className="py-1.5">
                  <div className="text-ink-900">{p.name}</div>
                  <div className="text-xs text-ink-400">{p.color} · part {p.part}</div>
                </td>
                <td className="py-1.5 text-right font-semibold">×{p.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EditPanel({ d, busy, onStarted }: { d: DesignData; busy: boolean; onStarted: () => void }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  if (!d.canEdit) return <p className="text-sm text-ink-600">Only the person who made this design can change it. <Link className="text-wish-700 underline" href="/">Make your own</Link>.</p>;
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setErr(null);
    const res = await fetch(`/api/designs/${d.id}/edits`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ instruction: text }) });
    const data = await res.json();
    if (!res.ok) return setErr(data.error?.message ?? "That didn't work.");
    track("design_edit", {});
    setText("");
    onStarted();
  };
  return (
    <div className="space-y-3">
      <ul className="max-h-60 space-y-2 overflow-auto text-sm">
        {d.versions.map((v) => (
          <li key={v.version} className="rounded-xl border-2 border-ink-100 bg-ink-50 px-3 py-2">
            <span className="font-medium text-ink-900">v{v.version}</span> <span className="text-ink-600">{v.instruction ?? "First design"}</span>
            <span className="text-ink-400"> · {v.pieceCount} pieces</span>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="space-y-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={300} placeholder="Make the roof blue, add a baseplate, make it smaller…" className="field text-sm" />
        {err && <p className="text-sm font-semibold text-coral-700">{err}</p>}
        <button disabled={busy || !text.trim()} className="btn-brick btn-blue w-full px-4 py-2">{busy ? "Working…" : "Change it"}</button>
      </form>
      <VisibilityToggle d={d} />
    </div>
  );
}

function VisibilityToggle({ d }: { d: DesignData }) {
  const [vis, setVis] = useState(d.visibility);
  const [copied, setCopied] = useState(false);
  const flip = async () => {
    const next = vis === "private" ? "unlisted" : "private";
    const res = await fetch(`/api/designs/${d.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ visibility: next }) });
    if (res.ok) setVis(next);
  };
  return (
    <div className="flex items-center justify-between border-t border-ink-100 pt-3 text-sm">
      <span className="text-ink-600">{vis === "private" ? "Only you can see this design." : "Anyone with the link can see it."}</span>
      <div className="flex gap-2">
        {vis !== "private" && (
          <button className="text-wish-700 underline" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</button>
        )}
        <button className="btn-ghost px-3 py-1" onClick={flip}>{vis === "private" ? "Share" : "Make private"}</button>
      </div>
    </div>
  );
}

function Files({ d }: { d: DesignData }) {
  const v = d.shownVersion ?? d.version;
  const files = [
    ["pdf", "Instruction booklet", "PDF to print or read on a tablet"],
    ["ldr", "3D model file", "LDraw .ldr, opens in Studio or LeoCAD"],
    ["csv", "Parts list", "Spreadsheet (CSV)"],
    ["xml", "BrickLink wanted list", "Upload to BrickLink to buy the parts yourself"],
  ];
  return (
    <ul className="space-y-2">
      {files.map(([f, name, desc]) => (
        <li key={f}>
          <a href={`/api/designs/${d.id}/files/${f}?v=${v}`} onClick={() => track("file_download", { format: f })} className="flex items-center justify-between rounded-xl border-2 border-ink-100 bg-white px-3 py-2 shadow-[0_3px_0_var(--color-ink-100)] hover:border-wish-300">
            <span>
              <span className="block font-medium text-ink-900">{name}</span>
              <span className="text-xs text-ink-500">{desc}</span>
            </span>
            <span className="chip border-wish-100 bg-wish-50 text-sm text-wish-700">Download</span>
          </a>
        </li>
      ))}
      <li className="pt-1 text-xs text-ink-400">Shipping regions: {Object.values(SHIP_REGIONS).map((r) => r.label).join(", ")}.</li>
    </ul>
  );
}

/** Keeps the page alive when the 3D view can't start (no WebGL, old device): shows a flat drawing instead. */
class ViewerBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn("3D view failed, showing the flat drawing", err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function FlatView({ model, visible, highlight }: { model: Model; visible: number[] | null; highlight: number[] | null }) {
  const svg = useMemo(
    () =>
      drawingToSvg(
        renderModel(model.elements, {
          scale: 14,
          baseplate: model.baseplate,
          visible: visible ? new Set(visible) : undefined,
          highlight: highlight ? new Set(highlight) : undefined,
        }),
        { strokeWidth: 0.7 },
      ),
    [model, visible, highlight],
  );
  return (
    <div className="flex h-full flex-col items-center justify-center p-4">
      <div className="h-full max-h-[520px] w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="mt-2 text-xs text-ink-400">3D view isn't available in this browser, so here is a drawing.</p>
    </div>
  );
}

const FIRMWARE_URL = "https://github.com/sngwtjwtkti/bricks/tree/main/firmware";
const KIND_LABEL = { heart: "The Heart", roller: "Drives", spark: "Smart part" } as const;

/** Bring to life: what moves, lights up and senses in this design, the electronics and the game. */
function LifePanel({ d }: { d: DesignData }) {
  const plan = useMemo(() => (d.model ? planLife(d.model, d.prompt) : null), [d.model, d.prompt]);
  if (!plan) return <p className="text-sm text-ink-600">The plan appears when the design is ready.</p>;
  const v = d.shownVersion ?? d.version;
  const buttons = plan.game.controls.filter((c) => c.type === "button");
  const joystick = plan.game.controls.some((c) => c.type === "joystick");
  return (
    <div className="max-h-[560px] space-y-4 overflow-auto text-sm">
      <div>
        <p className="font-semibold text-ink-900">Bring it to life</p>
        <p className="text-ink-600">{plan.summary}</p>
      </div>
      {plan.abilities && plan.abilities.length > 0 && (
        <div>
          <p className="font-semibold text-ink-900">What it does</p>
          <ul className="mt-1 space-y-0.5 text-xs">
            {plan.abilities.filter((a) => a.ports.length).map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span className="text-ink-700">{a.label}</span>
                {!a.asked && <span className="shrink-0 text-ink-400">added</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs font-semibold text-ink-500">
        {plan.nodes.length} board{plan.nodes.length === 1 ? "" : "s"}
        {plan.boardsBefore && plan.boardsBefore > plan.nodes.length ? ` (shared from ${plan.boardsBefore}, to keep the price down)` : ""}
      </p>
      <ul className="space-y-2">
        {plan.nodes.map((n) => (
          <li key={n.id} className="rounded-xl border-2 border-ink-100 bg-white px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-ink-900">{n.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${n.kind === "heart" ? "bg-ink-900 text-white" : "bg-sun-100 text-ink-900"}`}>{KIND_LABEL[n.kind]}</span>
            </div>
            <p className="text-xs text-ink-500">{plan.fit?.find((f) => f.node === n.id)?.bay.where ?? n.hides}</p>
            {n.ports.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {n.ports.map((p) => (
                  <li key={p.name} className="flex justify-between gap-2 text-xs">
                    <span className="text-ink-700">{p.does}</span>
                    <span className="shrink-0 font-mono text-ink-400">{p.pin}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <div>
        <p className="font-semibold text-ink-900">On your phone</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {joystick && <span className="rounded-full bg-wish-100 px-2.5 py-1 text-xs font-semibold text-wish-900">Joystick</span>}
          {buttons.map((b) => <span key={b.id} className="rounded-full bg-sun-100 px-2.5 py-1 text-xs font-semibold text-ink-900">{b.label}</span>)}
          <span className="rounded-full bg-ink-100 px-2.5 py-1 text-xs text-ink-700">Wake it up</span>
        </div>
        <a href={`/play/d-${d.id}`} className="btn-brick btn-blue mt-2 block px-3 py-2 text-center">Try the controls</a>
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <p className="font-semibold text-ink-900">Electronics</p>
          <p className="font-semibold text-ink-900">{money(Math.round(plan.electronicsUsd * 100))}</p>
        </div>
        <table className="mt-1 w-full text-xs">
          <tbody>
            {plan.bom.map((l) => (
              <tr key={l.id} className="border-b border-ink-100">
                <td className="py-1 pr-2 text-ink-700">{l.name}</td>
                <td className="py-1 text-right text-ink-500">×{l.qty}</td>
                <td className="py-1 pl-2 text-right text-ink-700">{money(Math.round(l.total * 100))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-ink-400">Prototype parts that plug together without soldering. Typical shop prices; check before buying.</p>
      </div>
      {plan.notes.length > 0 && <ul className="list-disc space-y-1 pl-4 text-xs text-ink-600">{plan.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <div className="space-y-2">
        <a href={`/api/designs/${d.id}/files/waku?v=${v}`} onClick={() => track("file_download", { format: "waku" })} className="btn-brick btn-blue block px-3 py-2 text-center">Download the firmware set file</a>
        <a href={`/api/designs/${d.id}/files/guide?v=${v}`} onClick={() => track("file_download", { format: "guide" })} className="block rounded-xl border-2 border-ink-100 bg-white px-3 py-2 font-semibold shadow-[0_3px_0_var(--color-ink-100)] text-center text-ink-800 hover:border-wish-300">Download the wiring and build guide</a>
        <a href={`/api/designs/${d.id}/files/life?v=${v}`} onClick={() => track("file_download", { format: "life" })} className="block rounded-xl border-2 border-ink-100 bg-white px-3 py-2 font-semibold shadow-[0_3px_0_var(--color-ink-100)] text-center text-ink-800 hover:border-wish-300">Download the full plan (JSON)</a>
        <p className="text-xs text-ink-500">
          Put the set file in the <a className="text-wish-700 underline" href={FIRMWARE_URL}>WAKU Engine firmware</a> folder and load it onto each board; the firmware README walks through it.
        </p>
      </div>
    </div>
  );
}
