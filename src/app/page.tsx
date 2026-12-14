import PromptForm from "@/components/prompt-form";
import { BRAND } from "@/lib/brand";
import { KIT_PRICES, money, SHIP_REGIONS } from "@/lib/pricing";
import { sampleGallery } from "@/lib/samples";

export default function Home() {
  const samples = sampleGallery();
  return (
    <>
      <section className="stud-bg">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-4 pb-16 pt-14 text-center sm:pt-20">
          <p className="mb-4 rounded-full bg-orange-100 px-3 py-1 text-sm font-medium text-orange-800">Your idea, as a real brick kit</p>
          <h1 className="text-4xl font-extrabold tracking-tight text-stone-900 sm:text-6xl">
            Describe it. <span className="text-orange-600">We design it.</span> We ship the bricks.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-stone-600">
            Type any model you can imagine. {BRAND.name} designs it from real bricks, checks that it holds together, shows it to you in 3D with step-by-step instructions, and sends you the kit.
          </p>
          <div className="mt-8 w-full max-w-3xl">
            <PromptForm />
          </div>
          <p className="mt-4 text-sm text-stone-500">Designing is free. You only pay if you order the kit.</p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-12">
        <h2 className="text-2xl font-bold text-stone-900">Made from a sentence</h2>
        <p className="mt-1 text-stone-600">Every one of these came from the words under it.</p>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3">
          {samples.map((s) => (
            <figure key={s.slug} className="rounded-3xl border border-stone-200 bg-white p-4">
              <div className="flex h-44 items-center justify-center [&>svg]:max-h-44 [&>svg]:w-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: s.svg }} />
              <figcaption className="mt-3 text-sm">
                <span className="text-stone-800">“{s.prompt}”</span>
                <span className="block text-stone-400">{s.pieces} pieces</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-12">
        <h2 className="text-2xl font-bold text-stone-900">How it works</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {[
            ["1", "Describe it", "A few words is enough: “a green tractor with big wheels”."],
            ["2", "See it in 3D", "Turn it around, look through every build step and the full parts list."],
            ["3", "Change anything", "“Make the roof blue”, “add a garden”. Each change is a new version."],
            ["4", "Get the kit", "We check the design, pack the exact parts with a printed booklet, and ship it."],
          ].map(([n, t, d]) => (
            <div key={n} className="rounded-3xl border border-stone-200 bg-white p-5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-600 font-bold text-white">{n}</span>
              <h3 className="mt-3 font-semibold text-stone-900">{t}</h3>
              <p className="mt-1 text-sm text-stone-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-12">
        <h2 className="text-2xl font-bold text-stone-900">Pricing</h2>
        <p className="mt-1 text-stone-600">Designing, changes and downloads are free. Kits are priced by size.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(["small", "medium", "large"] as const).map((t) => (
            <div key={t} className={`rounded-3xl border p-6 ${t === "medium" ? "border-orange-400 bg-orange-50" : "border-stone-200 bg-white"}`}>
              <h3 className="font-semibold text-stone-900">{KIT_PRICES[t].label}</h3>
              <p className="mt-2 text-3xl font-extrabold">{money(KIT_PRICES[t].cents)}</p>
              <p className="mt-1 text-sm text-stone-600">Up to {KIT_PRICES[t].maxPieces} pieces, printed booklet included.</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-stone-500">
          Shipping: {Object.values(SHIP_REGIONS).map((r) => `${r.label} ${money(r.cents)}`).join(" · ")}. Tax is added at checkout where it applies.
        </p>
      </section>

      <section className="mx-auto w-full max-w-3xl px-4 py-12">
        <h2 className="text-2xl font-bold text-stone-900">Questions</h2>
        <div className="mt-4 divide-y divide-stone-200 rounded-3xl border border-stone-200 bg-white">
          {[
            ["Are these real bricks?", "Yes. Every kit uses standard bricks that fit with the brick sets you already have. We are an independent company and not connected to any toy brand."],
            ["Will my model really hold together?", "The designer checks that every part connects to the rest, and a person checks every order before it's packed. If something looks wrong, we fix it or refund you."],
            ["Can I make characters from films or games?", "We can't make trademarked characters or brand logos. Describe your own version instead and we'll build that."],
            ["Can I build it with my own bricks?", "Yes. Download the free parts list and instructions, or upload the wanted list to BrickLink."],
          ].map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none font-medium text-stone-900">{q}</summary>
              <p className="mt-2 text-sm text-stone-600">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
