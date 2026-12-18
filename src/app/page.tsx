/**
 * Home ("website" in Dave's sketch, Dec 18 2026), top to bottom: hero carousel, the describe box with
 * idea chips, two rows of sets, your own figure, characters, gift cards, how it works, footer.
 */
import Link from "next/link";
import DescribeBox from "@/components/describe-box";
import HeroCarousel, { type Slide } from "@/components/hero-carousel";
import { IconCamera, IconHeart, IconPencil } from "@/components/icons";
import { CharacterCard, SetCard, StillOrFlat } from "@/components/shop-cards";
import { DEFAULT_FIGURE, FIGURE_PRICE_CENTS } from "@/lib/figure";
import { money } from "@/lib/pricing";
import { CHARACTERS, SETS, setsIn } from "@/lib/shop";

const SLIDES: Slide[] = [
  { href: "/create", kicker: "Create", title: "Describe it. We design it in real bricks.", cta: "Start creating", image: "/gallery/wizards-keep.png", bg: "bg-gradient-to-br from-wish-500 to-wish-800" },
  { href: "/shop?group=detail", kicker: "New: detail sets", title: "Landmarks with every small part", cta: "Shop detail sets", image: "/gallery/iron-tower.png", bg: "bg-gradient-to-br from-ink-700 to-ink-950" },
  { href: "/gift-cards", kicker: "Holiday gifts", title: "Give the wish, they pick the build", cta: "Gift cards", image: "/gallery/birthday-cake.png", bg: "bg-gradient-to-br from-coral-400 to-coral-700" },
  { href: "/shop?group=adventure", kicker: "Adventure", title: "Castles, pirates and a whole cast", cta: "Shop adventure sets", image: "/gallery/castle.png", bg: "bg-gradient-to-br from-sun-300 to-sun-500", ink: "text-ink-900" },
];

const HERO_FIGURE = { ...DEFAULT_FIGURE, name: "You", face: "grin" as const };

function Row({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <div className="flex items-end justify-between px-4">
        <h2 className="text-[26px] font-semibold text-ink-900">{title}</h2>
        <Link href={href} className="text-sm font-extrabold text-wish-700 hover:underline">See all</Link>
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
      <div className="px-4 pt-4">
        <HeroCarousel slides={SLIDES} />
      </div>

      <section className="px-4 pt-8" aria-labelledby="describe-title">
        <h1 id="describe-title" className="text-[30px] font-semibold leading-tight text-ink-900">
          What do you want to <span className="text-coral-500">build?</span>
        </h1>
        <p className="mb-4 mt-1 text-[15px] font-semibold text-ink-500">Type it or say it. We design it from real bricks, free. You only pay if you order the kit.</p>
        <DescribeBox />
      </section>

      <Row title="Shop sets" href="/shop">
        {first.map((s) => <SetCard key={s.slug} set={s} />)}
      </Row>
      <Row title="Detail sets and gifts" href="/shop?group=detail">
        {second.map((s) => <SetCard key={s.slug} set={s} />)}
      </Row>

      <section className="mx-4 mt-10 overflow-hidden rounded-[1.8rem] bg-gradient-to-b from-sun-200 to-sun-400 p-5 text-center" aria-labelledby="figure-title">
        <p className="text-xs font-extrabold uppercase tracking-wider text-ink-700">Your own figure · {money(FIGURE_PRICE_CENTS)}</p>
        <h2 id="figure-title" className="mt-1 text-[28px] font-semibold leading-tight text-ink-900">Turn yourself into a figure</h2>
        <div className="mx-auto mt-2 grid w-fit place-items-center">
          <StillOrFlat spec={HERO_FIGURE} size={190} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Link href="/figure?tab=photo" className="btn-brick btn-ink py-3 text-[16px]"><IconCamera size={19} /> From a photo</Link>
          <Link href="/figure" className="btn-ghost justify-center border-ink-900 bg-white py-3 font-display text-[16px] font-semibold text-ink-900"><IconPencil size={19} /> Design it</Link>
        </div>
        <p className="mt-3 text-xs font-semibold text-ink-700">Your photo stays on your phone. We only read its colours.</p>
      </section>

      <Row title="Shop characters" href="/shop?group=characters">
        {CHARACTERS.slice(0, 8).map((c) => <CharacterCard key={c.id} id={c.id} name={c.name} spec={c.spec} cents={c.cents} />)}
      </Row>

      <section className="mx-4 mt-10 rounded-[1.8rem] border-2 border-ink-100 bg-white p-5 shadow-[0_6px_0_var(--color-ink-100)]" aria-labelledby="gift-title">
        <h2 id="gift-title" className="text-center text-[26px] font-semibold text-ink-900">Gift card</h2>
        <p className="mt-1 text-center text-[15px] font-semibold text-ink-500">They describe their dream build. You give the bricks.</p>
        <div className="relative mx-auto mt-4 aspect-[1.6/1] w-full max-w-sm overflow-hidden rounded-[1.4rem] bg-gradient-to-br from-wish-500 to-wish-800 p-4 text-white shadow-[0_10px_24px_rgba(33,80,220,0.35)]">
          <div className="stud-bg-blue absolute inset-0 opacity-40" aria-hidden />
          <p className="relative font-display text-lg font-semibold">Wishbrick</p>
          <IconHeart className="absolute right-4 top-4 text-coral-300" size={26} />
          <span className="absolute bottom-4 left-4 rounded-xl bg-white px-3 py-1 font-display text-2xl font-semibold text-ink-900">$50</span>
          <span className="absolute -bottom-2 right-6">
            <StillOrFlat spec={{ ...DEFAULT_FIGURE, name: "Gift", face: "smile", torso: "red", print: "star", printColor: "yellow", hair: "beanie", hairColor: "red" }} size={92} />
          </span>
        </div>
        <Link href="/gift-cards" className="btn-brick mx-auto mt-5 flex w-full max-w-sm py-3 text-[17px]">Give a gift card</Link>
      </section>

      <section id="how" className="mx-4 mt-10 scroll-mt-24" aria-labelledby="how-title">
        <h2 id="how-title" className="text-[26px] font-semibold text-ink-900">How it works</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ["Describe it", "A few words is enough, typed or spoken."],
            ["See it in 3D", "Turn it around and look through every build step."],
            ["Change anything", "“Make the roof blue.” Each change is a new version."],
            ["Get the kit", "Real bricks and a printed booklet, checked by a person and shipped."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-2xl bg-white p-4 ring-2 ring-ink-100">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-wish-600 font-display text-lg font-semibold text-white">{i + 1}</span>
              <span><span className="block font-display text-lg font-semibold text-ink-900">{t}</span><span className="text-sm text-ink-600">{d}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm font-semibold text-ink-500">{SETS.length} ready-made sets, {CHARACTERS.length} characters, and anything you can describe.</p>
      </section>
    </div>
  );
}
