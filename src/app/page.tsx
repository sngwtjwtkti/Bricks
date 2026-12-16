import Link from "next/link";
import Image from "next/image";
import PromptForm from "@/components/prompt-form";
import { BRAND } from "@/lib/brand";
import gallery from "@/lib/gallery.json";
import { KIT_PRICES, money, SHIP_REGIONS } from "@/lib/pricing";

const STEP_COLORS = ["bg-wish-600", "bg-coral-500", "bg-sun-400 text-ink-900", "bg-mint-500"];
const TIER_BAND = { small: "bg-sun-400", medium: "bg-coral-500", large: "bg-wish-600" } as const;

export default function Home() {
  const hero = gallery[0];
  return (
    <>
      <section className="stud-bg overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-12 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div className="text-center lg:text-left">
            <p className="chip mb-5 text-sm text-wish-700">
              <span className="h-2.5 w-2.5 rounded-full bg-coral-500" /> Your idea, as a real brick kit
            </p>
            <h1 className="text-4xl font-semibold leading-[1.05] text-ink-900 sm:text-6xl">
              Describe it.{" "}
              <span className="relative inline-block">
                <span className="relative z-10 text-wish-600">We design it.</span>
                <span aria-hidden className="absolute inset-x-0 bottom-1 -z-0 h-3 rounded bg-sun-300/80" />
              </span>{" "}
              We ship the <span className="text-coral-500">bricks</span>.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-ink-600 lg:mx-0">
              Type any model you can imagine. {BRAND.name} designs it from real bricks, checks that every part locks in, shows it to you in 3D with step-by-step instructions, and sends you the kit.
            </p>
            <div className="mt-8">
              <PromptForm />
            </div>
            <p className="mt-4 text-sm font-semibold text-ink-500">Designing is free. You only pay if you order the kit.</p>
          </div>
          <figure className="plate studs-top relative mx-auto w-full max-w-xl p-3 [--stud-color:var(--color-ink-100)]">
            <Image src={`/gallery/${hero.slug}.png`} alt={hero.title} width={720} height={540} priority className="h-auto w-full rounded-2xl bg-white" />
            <figcaption className="flex items-center justify-between gap-3 px-2 pb-1 pt-3 text-sm">
              <span className="font-bold text-ink-800">“{hero.prompt}”</span>
              <span className="chip shrink-0 border-wish-100 bg-wish-50 text-wish-700">{hero.pieces} pieces</span>
            </figcaption>
            <span aria-hidden className="absolute -right-3 -top-4 grid h-14 w-14 rotate-12 place-items-center rounded-2xl bg-sun-400 font-display text-sm font-semibold text-ink-900 shadow-[0_4px_0_var(--color-sun-600)]">
              Real
              <br />
              parts
            </span>
          </figure>
        </div>
        <div className="brick-strip" />
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pt-12">
        <Link href="/figure" className="plate studs-top flex flex-wrap items-center justify-between gap-4 p-6 hover:border-wish-300 [--stud-color:var(--color-ink-100)]">
          <div>
            <p className="chip mb-2 text-sm text-wish-700"><span className="h-2.5 w-2.5 rounded-full bg-sun-400" /> New</p>
            <h2 className="text-2xl font-semibold text-ink-900">Your figure</h2>
            <p className="mt-1 max-w-xl text-ink-600">Build a printed figure of yourself or start from a photo (it never leaves your device). Or pick a character from an old story, like a great detective or a wizard.</p>
          </div>
          <span className="btn-brick btn-blue px-5 py-2.5">Make your figure</span>
        </Link>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-14">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-3xl font-semibold text-ink-900">Made from a sentence</h2>
            <p className="mt-1 text-ink-600">Each of these came from the words under it, designed by our free designer.</p>
          </div>
        </div>
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {gallery.slice(1).map((s) => (
            <figure key={s.slug} className="plate studs-top p-3 [--stud-color:var(--color-ink-100)]">
              <Image src={`/gallery/${s.slug}.png`} alt={s.title} width={720} height={540} className="h-auto w-full rounded-xl bg-white" />
              <figcaption className="px-1 pb-1 pt-3 text-sm">
                <span className="line-clamp-2 font-bold text-ink-800">“{s.prompt}”</span>
                <span className="mt-2 flex gap-2 text-xs">
                  <span className="chip px-2 py-0.5">{s.pieces} pieces</span>
                  <span className="chip px-2 py-0.5 capitalize">{s.tier}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="how" className="stud-bg-blue scroll-mt-20 text-white">
        <div className="mx-auto w-full max-w-7xl px-4 py-14">
          <h2 className="text-3xl font-semibold">How it works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-4">
            {[
              ["Describe it", "A few words is enough: “a green tractor with big wheels”."],
              ["See it in 3D", "Turn it around, look through every build step and the full parts list."],
              ["Change anything", "“Make the roof blue”, “add a garden”. Each change is a new version."],
              ["Get the kit", "We check the design, pack the exact parts with a printed booklet, and ship it."],
            ].map(([t, d], i) => (
              <div key={t} className="plate studs-top p-5 text-ink-900 [--stud-color:var(--color-ink-100)]">
                <span className={`grid h-11 w-11 place-items-center rounded-xl font-display text-xl font-semibold text-white shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)] ${STEP_COLORS[i]}`}>{i + 1}</span>
                <h3 className="mt-3 text-lg font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-ink-600">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-14">
        <h2 className="text-3xl font-semibold text-ink-900">Pricing</h2>
        <p className="mt-1 text-ink-600">Designing, changes and downloads are free. Kits are priced by size.</p>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {(["small", "medium", "large"] as const).map((t) => (
            <div key={t} className={`plate overflow-hidden ${t === "medium" ? "border-coral-200 shadow-[0_5px_0_var(--color-coral-200)]" : ""}`}>
              <div className={`h-3 ${TIER_BAND[t]}`} />
              <div className="p-6">
                <h3 className="text-lg font-semibold text-ink-900">{KIT_PRICES[t].label}</h3>
                <p className="mt-2 font-display text-4xl font-semibold">{money(KIT_PRICES[t].cents)}</p>
                <p className="mt-1 text-sm text-ink-600">Up to {KIT_PRICES[t].maxPieces} pieces, printed booklet included.</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-sm text-ink-500">
          Shipping: {Object.values(SHIP_REGIONS).map((r) => `${r.label} ${money(r.cents)}`).join(" · ")}. Tax is added at checkout where it applies.
        </p>
      </section>

      <section className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4">
        <h2 className="text-3xl font-semibold text-ink-900">Questions</h2>
        <div className="plate mt-6 divide-y-2 divide-ink-100">
          {[
            ["Are these real bricks?", "Yes. Every kit uses standard bricks that fit with the brick sets you already have. We are an independent company and not connected to any toy brand."],
            ["Will my model really hold together?", "The designer only uses parts that exist in the colours shown, checks that every part locks into the rest, and a person checks every order before it's packed. If something looks wrong, we fix it or refund you."],
            ["Can I make characters from films or games?", "We can't make trademarked characters or brand logos. Describe your own version instead and we'll build that."],
            ["Can I build it with my own bricks?", "Yes. Download the free parts list and instructions, or upload the wanted list to BrickLink."],
          ].map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between font-bold text-ink-900">
                {q}
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-wish-50 text-wish-700 transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm text-ink-600">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
