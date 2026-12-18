"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { hexOf } from "@/lib/engine/catalog";
import { extraParts } from "@/lib/engine/extras";
import type { Model, PartLine } from "@/lib/engine/build";
import { KIT_PRICES, lifeAddOnCents, money, quote, SHIP_REGIONS } from "@/lib/pricing";
import { planLife } from "@/lib/life/plan";
import { track } from "./analytics";

const BrickViewer = dynamic(() => import("./brick-viewer"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-stone-400">Loading 3D view…</div> });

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
      const res = await fetch(`/api/designs/${d.id}?model=1${v ? `&v=${v}` : ""}`, { cache: "no-store" });
      if (res.ok) setD(await res.json());
    },
    [d.id],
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
      <section className="flex min-h-[420px] flex-col overflow-hidden rounded-3xl border border-stone-200 bg-gradient-to-b from-white to-orange-50/60">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-3">
          <div>
            <h1 className="text-xl font-bold text-stone-900">{d.title}</h1>
            <p className="text-sm text-stone-500">“{d.prompt}”</p>
          </div>
          {d.versions.length > 1 && (
            <select
              className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-sm"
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
            <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-stone-900/85 px-4 py-1.5 text-sm text-white shadow">Working on your change…</div>
          )}
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        {d.status === "ready" || d.model ? (
          <>
            <Facts d={d} />
            <nav className="grid grid-cols-6 gap-1 rounded-2xl bg-stone-100 p-1 text-sm font-medium">
              {(["order", "steps", "parts", "alive", "edit", "files"] as Tab[]).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={`rounded-xl px-2 py-2 capitalize ${tab === t ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}>
                  {t === "edit" ? "Change" : t}
                </button>
              ))}
            </nav>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              {tab === "order" && <OrderPanel d={d} signedIn={signedIn} email={email} />}
              {tab === "steps" && <StepsInfo />}
              {tab === "parts" && <PartsTable parts={d.parts ?? []} />}
              {tab === "alive" && <LifePanel d={d} />}
              {tab === "edit" && <EditPanel d={d} busy={busy} onStarted={() => { setViewVersion(null); setD({ ...d, status: "queued" }); }} />}
              {tab === "files" && <Files d={d} />}
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-stone-200 bg-white p-5 text-stone-600">
            <p className="font-medium text-stone-900">What happens now</p>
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
          <p className="text-lg font-semibold text-stone-900">We couldn't design this one.</p>
          <p className="mt-1 text-stone-600">{error ?? "Please try different words."}</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-orange-600 px-5 py-2 font-semibold text-white">Try another idea</Link>
        </div>
      </div>
    );
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div>
        <div className="mx-auto mb-4 flex h-16 w-16 animate-bounce items-end justify-center gap-1">
          <span className="h-6 w-5 rounded-sm bg-red-500" />
          <span className="h-10 w-5 rounded-sm bg-yellow-400" />
          <span className="h-8 w-5 rounded-sm bg-blue-500" />
        </div>
        <p className="text-lg font-semibold text-stone-900">Designing your model…</p>
        <p className="mt-1 text-sm text-stone-500">This usually takes under a minute. You can leave this page open.</p>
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
        <BrickViewer elements={model.elements} baseplate={model.baseplate} extras={model.extras} visible={visible} highlight={highlight} visibleExtras={visibleExtras} highlightExtras={highlightExtras} autoRotate={!showSteps} />
      </div>
      {showSteps && (
        <div className="border-t border-stone-200 bg-white/90 px-4 py-3">
          <div className="flex items-center gap-3">
            <button className="rounded-lg border px-3 py-1" onClick={() => setStep(Math.max(1, step - 1))} disabled={step <= 1}>‹</button>
            <input type="range" min={1} max={model.steps.length} value={step} onChange={(e) => setStep(Number(e.target.value))} className="flex-1 accent-orange-600" />
            <button className="rounded-lg border px-3 py-1" onClick={() => setStep(Math.min(model.steps.length, step + 1))} disabled={step >= model.steps.length}>›</button>
            <span className="w-28 text-right text-sm font-medium">Step {step} of {model.steps.length}</span>
          </div>
          {model.stepLabels?.[step - 1] && <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-orange-700">{model.stepLabels[step - 1]}</p>}
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {newParts.map((p) => (
              <span key={p.name + p.color} className="flex items-center gap-1 rounded-full bg-stone-100 px-2 py-1">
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
      {d.notes.length > 0 && <p className="col-span-3 text-left text-xs text-stone-500">{d.notes.join(" ")}</p>}
    </div>
  );
}

function Fact({ label, value, tone }: { label: string; value: string | number; tone?: "warn" }) {
  return (
    <div className={`rounded-2xl border px-2 py-3 ${tone === "warn" ? "border-amber-300 bg-amber-50" : "border-stone-200 bg-white"}`}>
      <div className="text-xl font-bold text-stone-900">{value}</div>
      <div className="text-xs text-stone-500">{label}</div>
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
  const canLive = !!life && life.nodes.length > 1;
  const lifeCents = canLive ? lifeAddOnCents(life.electronicsUsd) : 0;
  const q = d.pieceCount ? quote(d.pieceCount, country, alive && canLive ? lifeCents : 0) : null;
  if (!q)
    return <p className="text-sm text-stone-600">This design has {d.pieceCount} pieces, more than our largest kit ({KIT_PRICES.large.maxPieces}). Use the Change tab to ask for a smaller version.</p>;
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
        <span className="font-semibold text-stone-900">{KIT_PRICES[q.tier].label}</span>
        <span className="text-2xl font-bold">{money(q.kitCents)}</span>
      </div>
      <p className="text-sm text-stone-600">All {d.pieceCount} pieces in a box with a printed instruction booklet.</p>
      {canLive && (
        <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm ${alive ? "border-orange-500 bg-orange-50" : "border-stone-200"}`}>
          <input type="checkbox" checked={alive} onChange={(e) => setAlive(e.target.checked)} className="mt-1 h-4 w-4 accent-orange-600" />
          <span>
            <span className="font-semibold text-stone-900">Make it alive (+{money(lifeCents)})</span>
            <br />
            <span className="text-stone-600">{life.nodes.length} electronic parts, tested and loaded with this set&apos;s code. {life.mode === "game" ? "Play it from your phone." : "Your phone runs the show."} See the Alive tab for what&apos;s inside.</span>
          </span>
        </label>
      )}
      <label className="block text-sm">
        <span className="text-stone-600">Ship to</span>
        <select value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2">
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
      </label>
      {!signedIn && (
        <label className="block text-sm">
          <span className="text-stone-600">Email for order updates</span>
          <input type="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder="you@example.com" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2" />
        </label>
      )}
      <div className="space-y-1 border-t border-stone-100 pt-3 text-sm">
        <Row k="Kit" v={money(q.kitCents)} />
        {q.lifeCents > 0 && <Row k="Make it alive" v={money(q.lifeCents)} />}
        <Row k="Shipping" v={money(q.shippingCents)} />
        <Row k="Total" v={money(q.totalCents)} bold />
        <p className="text-xs text-stone-400">{q.taxNote}</p>
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <button onClick={order} disabled={going || d.status !== "ready"} className="w-full rounded-full bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700 disabled:opacity-50">
        {going ? "Opening checkout…" : `Order this ${q.lifeCents ? "living kit" : "kit"} for ${money(q.totalCents)}`}
      </button>
      <p className="text-xs text-stone-500">We check every design by hand before it's packed. Ships in about 1 to 2 weeks.</p>
    </div>
  );
}

const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className={`flex justify-between ${bold ? "font-semibold text-stone-900" : "text-stone-600"}`}>
    <span>{k}</span>
    <span>{v}</span>
  </div>
);

function StepsInfo() {
  return <p className="text-sm text-stone-600">Use the slider under the model to go through the build step by step. The new parts for each step are shown in colour; the booklet PDF has the same steps.</p>;
}

function PartsTable({ parts }: { parts: PartLine[] }) {
  const total = parts.reduce((n, p) => n + p.qty, 0);
  return (
    <div>
      <p className="mb-2 text-sm text-stone-600">{parts.length} kinds of part, {total} pieces in all.</p>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full text-sm">
          <tbody>
            {parts.map((p) => (
              <tr key={p.part + p.color} className="border-b border-stone-100">
                <td className="py-1.5 pr-2">
                  <span className="inline-block h-4 w-4 rounded border border-black/20 align-middle" style={{ background: hexOf(p.color) }} />
                </td>
                <td className="py-1.5">
                  <div className="text-stone-900">{p.name}</div>
                  <div className="text-xs text-stone-400">{p.color} · part {p.part}</div>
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
  if (!d.canEdit) return <p className="text-sm text-stone-600">Only the person who made this design can change it. <Link className="text-orange-700 underline" href="/">Make your own</Link>.</p>;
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
          <li key={v.version} className="rounded-xl bg-stone-50 px-3 py-2">
            <span className="font-medium text-stone-900">v{v.version}</span> <span className="text-stone-600">{v.instruction ?? "First design"}</span>
            <span className="text-stone-400"> · {v.pieceCount} pieces</span>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="space-y-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={300} placeholder="Make the roof blue, add a baseplate, make it smaller…" className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
        {err && <p className="text-sm text-red-700">{err}</p>}
        <button disabled={busy || !text.trim()} className="w-full rounded-full bg-stone-900 px-4 py-2 font-semibold text-white disabled:opacity-40">{busy ? "Working…" : "Change it"}</button>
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
    <div className="flex items-center justify-between border-t border-stone-100 pt-3 text-sm">
      <span className="text-stone-600">{vis === "private" ? "Only you can see this design." : "Anyone with the link can see it."}</span>
      <div className="flex gap-2">
        {vis !== "private" && (
          <button className="text-orange-700 underline" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</button>
        )}
        <button className="rounded-full border px-3 py-1" onClick={flip}>{vis === "private" ? "Share" : "Make private"}</button>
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
          <a href={`/api/designs/${d.id}/files/${f}?v=${v}`} onClick={() => track("file_download", { format: f })} className="flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2 hover:border-orange-400">
            <span>
              <span className="block font-medium text-stone-900">{name}</span>
              <span className="text-xs text-stone-500">{desc}</span>
            </span>
            <span className="text-orange-700">Download</span>
          </a>
        </li>
      ))}
      <li className="pt-1 text-xs text-stone-400">Shipping regions: {Object.values(SHIP_REGIONS).map((r) => r.label).join(", ")}.</li>
    </ul>
  );
}

const FIRMWARE_URL = "https://github.com/sngwtjwtkti/bricks/tree/claude/brick-kit-platform-n63iu4/firmware";
const KIND_LABEL = { heart: "The Heart", roller: "Drives", spark: "Smart part" } as const;

/** Bring to life: what moves, lights up and senses in this design, the electronics and the game. */
function LifePanel({ d }: { d: DesignData }) {
  const plan = useMemo(() => (d.model ? planLife(d.model, d.prompt) : null), [d.model, d.prompt]);
  if (!plan) return <p className="text-sm text-stone-600">The plan appears when the design is ready.</p>;
  const v = d.shownVersion ?? d.version;
  const buttons = plan.game.controls.filter((c) => c.type === "button");
  const joystick = plan.game.controls.some((c) => c.type === "joystick");
  return (
    <div className="max-h-[560px] space-y-4 overflow-auto text-sm">
      <div>
        <p className="font-semibold text-stone-900">Bring it to life</p>
        <p className="text-stone-600">{plan.summary}</p>
      </div>
      <ul className="space-y-2">
        {plan.nodes.map((n) => (
          <li key={n.id} className="rounded-xl bg-stone-50 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-stone-900">{n.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${n.kind === "heart" ? "bg-stone-900 text-white" : "bg-orange-100 text-orange-800"}`}>{KIND_LABEL[n.kind]}</span>
            </div>
            <p className="text-xs text-stone-500">{n.hides}</p>
            {n.ports.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {n.ports.map((p) => (
                  <li key={p.name} className="flex justify-between gap-2 text-xs">
                    <span className="text-stone-700">{p.does}</span>
                    <span className="shrink-0 font-mono text-stone-400">{p.pin}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <div>
        <p className="font-semibold text-stone-900">On your phone</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {joystick && <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs text-sky-900">Joystick</span>}
          {buttons.map((b) => <span key={b.id} className="rounded-full bg-orange-100 px-2.5 py-1 text-xs text-orange-900">{b.label}</span>)}
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs text-stone-700">Wake it up</span>
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <p className="font-semibold text-stone-900">Electronics</p>
          <p className="font-semibold text-stone-900">{money(Math.round(plan.electronicsUsd * 100))}</p>
        </div>
        <table className="mt-1 w-full text-xs">
          <tbody>
            {plan.bom.map((l) => (
              <tr key={l.id} className="border-b border-stone-100">
                <td className="py-1 pr-2 text-stone-700">{l.name}</td>
                <td className="py-1 text-right text-stone-500">×{l.qty}</td>
                <td className="py-1 pl-2 text-right text-stone-700">{money(Math.round(l.total * 100))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-stone-400">Prototype parts that plug together without soldering. Typical shop prices; check before buying.</p>
      </div>
      {plan.notes.length > 0 && <ul className="list-disc space-y-1 pl-4 text-xs text-stone-600">{plan.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <div className="space-y-2">
        <a href={`/api/designs/${d.id}/files/waku?v=${v}`} onClick={() => track("file_download", { format: "waku" })} className="block rounded-xl bg-stone-900 px-3 py-2 text-center font-semibold text-white">Download the firmware set file</a>
        <a href={`/api/designs/${d.id}/files/life?v=${v}`} onClick={() => track("file_download", { format: "life" })} className="block rounded-xl border border-stone-200 px-3 py-2 text-center text-stone-800 hover:border-orange-400">Download the full plan (JSON)</a>
        <p className="text-xs text-stone-500">
          Put the set file in the <a className="text-orange-700 underline" href={FIRMWARE_URL}>WAKU Engine firmware</a> folder and load it onto each board; the firmware README walks through it.
        </p>
      </div>
    </div>
  );
}
