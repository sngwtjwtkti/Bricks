"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KIT_PRICES, money } from "@/lib/pricing";
import { track } from "./analytics";

const IDEAS = ["A red fire truck with a ladder", "A cozy blue cottage with a garden", "A friendly green dinosaur", "A rocket ship ready for launch", "A yellow rubber duck", "A little sailboat"];

export default function PromptForm() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [tier, setTier] = useState<"small" | "medium" | "large">("medium");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const res = await fetch("/api/designs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt, tier }) });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error?.message ?? "Something went wrong.");
      setBusy(false);
      return;
    }
    track("design_started", { tier });
    router.push(`/d/${data.id}`);
  };

  return (
    <form onSubmit={submit} className="w-full">
      <div className="rounded-3xl border border-stone-300 bg-white p-2 shadow-lg shadow-orange-900/5 focus-within:border-orange-500">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={2}
          maxLength={500}
          required
          placeholder="Describe your model… e.g. a red vintage car with white wheels"
          className="w-full resize-none rounded-2xl px-4 py-3 text-lg outline-none placeholder:text-stone-400"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-1">
          <div className="flex gap-1 rounded-full bg-stone-100 p-1 text-sm">
            {(["small", "medium", "large"] as const).map((t) => (
              <button type="button" key={t} onClick={() => setTier(t)} className={`rounded-full px-3 py-1 ${tier === t ? "bg-white font-semibold shadow-sm" : "text-stone-500"}`}>
                {KIT_PRICES[t].label.replace(" kit", "")} <span className="text-stone-400">{money(KIT_PRICES[t].cents).replace(".00", "")}</span>
              </button>
            ))}
          </div>
          <button disabled={busy || prompt.trim().length < 3} className="rounded-full bg-orange-600 px-6 py-2.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-50">
            {busy ? "Starting…" : "Design it free"}
          </button>
        </div>
      </div>
      {err && <p className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{err}</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {IDEAS.map((i) => (
          <button type="button" key={i} onClick={() => setPrompt(i)} className="rounded-full border border-stone-200 bg-white px-3 py-1 text-sm text-stone-600 hover:border-orange-400">
            {i}
          </button>
        ))}
      </div>
    </form>
  );
}
