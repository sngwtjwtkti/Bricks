/**
 * Home ("website" in Dave's sketch, Dec 18 2026; "Sunday light" brand the same day), top to bottom: hero carousel, the describe box with
 * idea chips, two rows of sets, your own figure, characters, gift cards, how it works, footer.
 */
import Link from "next/link";
import DescribeBox from "@/components/describe-box";
import HeroCarousel, { type Slide } from "@/components/hero-carousel";
import { Hills, Stage, StudType } from "@/components/brand";
import { GiftCardArt } from "@/components/gift-card-maker";
import { IconCamera, IconPencil } from "@/components/icons";
import { CharacterCard, SetCard, StillOrFlat } from "@/components/shop-cards";
import { DEFAULT_FIGURE, FIGURE_PRICE_CENTS } from "@/lib/figure";
import { money } from "@/lib/pricing";
import { CHARACTERS, SETS, setsIn } from "@/lib/shop";

const SLIDES: Slide[] = [
  { href: "/create", kicker: "Create", title: "Say it. We build it in real bricks.", cta: "Start creating", image: "/gallery/wizards-keep.png", tone: "day" },
  { href: "/shop?group=detail", kicker: "New: detail sets", title: "Tiny landmarks, every little part", cta: "Shop detail sets", image: "/gallery/iron-tower.png", tone: "golden" },
  { href: "/gift-cards", kicker: "Gifts", title: "Give a wish. They pick the build.", cta: "Gift cards", image: "/gallery/birthday-cake.png", tone: "dusk", light: true },
  { href: "/shop?group=adventure", kicker: "Adventure", title: "Castles, pirates and a whole cast", cta: "Shop adventure", image: "/gallery/castle.png", tone: "meadow" },
];

const STEP_TILES = ["bg-wish-500 text-white", "bg-sun-400 text-ink-900", "bg-coral-500 text-white", "bg-mint-500 text-white"];

const HERO_FIGURE = { ...DEFAULT_FIGURE, name: "You", face: "grin" as const };

function Row({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <div className="flex items-end justify-between px-4">
        <h2 className="text-[27px] leading-none text-ink-900">{title}</h2>
        <Link href={href} className="rounded-full px-1 text-sm font-extrabold text-ink-900 underline decoration-coral-500 decoration-2 underline-offset-4 hover:text-coral-600">See all</Link>
      </div>
      <div className="no-scrollbar snap-row mt-4 flex gap-4 overflow-x-auto px-4 pb-3">{children}</div>
    </section>
  );
}

export default function Home() {
  const first = [...setsIn("adventure"), ...setsIn("play")].slice(0, 6);
  const second = [...setsIn("detail"), ...setsIn("celebrate")];
  return (
    <div className="mx-auto w-full max-w-3xl pb-6 lg:max-w-5xl">
      <div className="px-4 pt-3">
        <HeroCarousel slides={SLIDES} />
      </div>

      <section className="mx-4 mt-6 overflow-hidden rounded-[2rem] bg-coral-500" aria-labelledby="describe-title">
        <div className="px-5 pb-2 pt-7">
          <StudType as="h1" text={"Got an\nidea?"} size={5.2} color="paper" className="block" />
          <span id="describe-title" className="sr-only">What do you want to build?</span>
          <p className="mb-5 mt-4 max-w-md text-[16px] font-semibold leading-snug text-ink-900">Describe any little world, typed or said. We design it in real bricks for free. You only pay if you want the box.</p>
          <DescribeBox />
        </div>
        <Hills tone="clay" className="-mt-2 h-12 opacity-90" />
      </section>

      <Row title="Shop sets" href="/shop">
        {first.map((s) => <SetCard key={s.slug} set={s} />)}
      </Row>
      <Row title="Detail sets and gifts" href="/shop?group=detail">
        {second.map((s) => <SetCard key={s.slug} set={s} />)}
      </Row>

      <section className="mx-4 mt-10 overflow-hidden rounded-[2rem] shadow-[0_18px_40px_-20px_rgba(120,72,20,0.5)]" aria-labelledby="figure-title">
        <Stage tone="golden" className="px-5 pb-5 pt-6 text-center">
          <p className="eyebrow text-ink-700">Your own figure · {money(FIGURE_PRICE_CENTS)}</p>
          <h2 id="figure-title" className="mx-auto mt-1 max-w-[14ch] text-[32px] leading-[0.98] text-ink-900">Turn yourself into a figure</h2>
          <div className="mx-auto mt-2 grid w-fit animate-bob place-items-center">
            <StillOrFlat spec={HERO_FIGURE} size={190} />
          </div>
          <div className="relative z-10 mt-3 grid grid-cols-2 gap-2.5">
            <Link href="/figure?tab=photo" className="btn-brick btn-ink py-3 text-[16px]"><IconCamera size={19} /> From a photo</Link>
            <Link href="/figure" className="btn-ghost justify-center py-3 font-display text-[16px] text-ink-900"><IconPencil size={19} /> Design it</Link>
          </div>
          <p className="relative z-10 mt-3 text-xs font-semibold text-ink-700">Your photo stays on your phone. We only read its colours.</p>
        </Stage>
      </section>

      <Row title="Shop characters" href="/shop?group=characters">
        {CHARACTERS.slice(0, 8).map((c) => <CharacterCard key={c.id} id={c.id} name={c.name} spec={c.spec} cents={c.cents} />)}
      </Row>

      <section className="plate mx-4 mt-10 p-5" aria-labelledby="gift-title">
        <p className="eyebrow text-center text-coral-600">Gift card</p>
        <h2 id="gift-title" className="mx-auto mt-1 max-w-[16ch] text-center text-[30px] leading-[1] text-ink-900">Give a wish. They pick the build.</h2>
        <div className="mx-auto mt-5 max-w-sm"><GiftCardArt cents={5000} style="stars" /></div>
        <Link href="/gift-cards" className="btn-brick mx-auto mt-5 flex w-full max-w-sm py-3.5 text-[17px]">Give a gift card</Link>
      </section>

      <section id="how" className="mx-4 mt-10 scroll-mt-24" aria-labelledby="how-title">
        <h2 id="how-title" className="text-[27px] text-ink-900">How it works</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ["Describe it", "A few words is enough, typed or spoken."],
            ["See it in 3D", "Turn it around and look through every build step."],
            ["Change anything", "“Make the roof blue.” Each change is a new version."],
            ["Get the kit", "Real bricks and a printed booklet, checked by a person and shipped."],
          ].map(([t, d], i) => (
            <li key={t} className="plate flex gap-3 p-4">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[0.8rem] font-display text-lg shadow-[inset_0_-3px_0_rgba(0,0,0,0.18)] ${STEP_TILES[i]}`}>{i + 1}</span>
              <span><span className="block font-display text-[19px] text-ink-900">{t}</span><span className="text-sm text-ink-600">{d}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm font-semibold text-ink-600">{SETS.length} ready-made sets, {CHARACTERS.length} characters, and anything you can describe.</p>
      </section>
    </div>
  );
}
