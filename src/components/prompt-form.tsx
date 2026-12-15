"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KIT_PRICES, money } from "@/lib/pricing";
import { track } from "./analytics";

const IDEAS = ["A soccer stadium", "A farm with a tractor and cows", "A red fire truck", "A space rocket launch", "A friendly green dinosaur", "A castle with a dragon"];
const TIER_COLORS = { small: "bg-sun-300", medium: "bg-coral-400", large: "bg-wish-500" } as const;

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
    if (data.design) {
      // Demo mode without a database: keep the finished design in this tab so its page can show it.
      try {
        sessionStorage.setItem(`wb:design:${data.id}`, JSON.stringify(data.design));
      } catch {
        /* storage full or blocked */
      }
    }
    router.push(`/d/${data.id}`);
  };

  return (
    <form onSubmit={submit} className="w-full">
      <div className="plate studs-top p-3 text-left [--stud-color:var(--color-ink-100)] focus-within:border-wish-400">
        <label htmlFor="prompt" className="sr-only">
          Describe your model
        </label>
        <textarea
          id="prompt"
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
          placeholder="Describe your model… e.g. a soccer stadium with two teams"
          className="w-full resize-none rounded-2xl bg-ink-50 px-4 py-3 text-lg font-semibold outline-none placeholder:font-normal placeholder:text-ink-400 focus:bg-white"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div role="radiogroup" aria-label="Kit size" className="flex gap-1.5">
            {(["small", "medium", "large"] as const).map((t) => (
              <button
                type="button"
                role="radio"
                aria-checked={tier === t}
                key={t}
                onClick={() => setTier(t)}
                className={`flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-sm font-bold transition ${tier === t ? "border-ink-900 bg-white shadow-[0_3px_0_var(--color-ink-900)]" : "border-ink-100 bg-ink-50 text-ink-500 hover:border-ink-200"}`}
              >
                <span className={`h-3 w-3 rounded-[3px] ${TIER_COLORS[t]}`} />
                {KIT_PRICES[t].label.replace(" kit", "")}
                <span className="font-semibold text-ink-400">{money(KIT_PRICES[t].cents).replace(".00", "")}</span>
              </button>
            ))}
          </div>
          <button disabled={busy || prompt.trim().length < 3} className="btn-brick px-7 py-3 text-lg">
            {busy ? "Starting…" : "Design it free"}
          </button>
        </div>
      </div>
      {err && <p className="mt-3 rounded-xl bg-coral-50 px-4 py-2 text-sm font-semibold text-coral-700">{err}</p>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {IDEAS.map((i) => (
          <button type="button" key={i} onClick={() => setPrompt(i)} className="chip text-sm text-ink-600 hover:border-wish-300 hover:text-wish-700">
            {i}
          </button>
        ))}
      </div>
    </form>
  );
}
