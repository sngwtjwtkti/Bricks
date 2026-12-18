"use client";
/** The hero carousel with dots from the sketch. Swipe on a phone; it also moves on by itself. */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Stage, Tilt, type StageTone } from "./brand";

/** A slide is a model on its stage: day, golden hour, dusk or meadow light. */
export type Slide = { href: string; kicker: string; title: string; cta: string; image: string; tone: StageTone; light?: boolean };

export default function HeroCarousel({ slides }: { slides: Slide[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const on = () => setAt(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      const el = row.current;
      if (!el) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % slides.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 5000);
    return () => clearInterval(t);
  }, [paused, slides.length]);

  const go = (i: number) => row.current?.scrollTo({ left: i * row.current.clientWidth, behavior: "smooth" });

  return (
    <section aria-roledescription="carousel" aria-label="Highlights" onPointerDown={() => setPaused(true)} onFocus={() => setPaused(true)}>
      <div ref={row} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[2rem] shadow-[0_18px_40px_-18px_rgba(120,72,20,0.45)]">
        {slides.map((s, i) => (
          <Link key={s.title} href={s.href} aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}: ${s.title}`} className="relative block w-full shrink-0 snap-start">
            <Stage tone={s.tone} className="h-[400px] sm:h-[440px]">
              <div className={`relative z-10 p-6 ${s.light ? "text-white" : "text-ink-900"}`}>
                <p className="eyebrow opacity-80">{s.kicker}</p>
                <h2 className="mt-1.5 max-w-[16ch] text-[32px] leading-[0.98] sm:text-[42px]">{s.title}</h2>
              </div>
              <div className="absolute inset-x-[3%] bottom-[-4%] mx-auto max-w-[620px] animate-bob">
                <Image src={s.image} alt="" width={960} height={720} className="h-auto w-full drop-shadow-[0_18px_18px_rgba(60,40,10,0.18)]" priority={i === 0} sizes="(max-width: 768px) 100vw, 620px" />
              </div>
              <Tilt bottomOnly />
              <span className="absolute bottom-5 left-5 z-10 rounded-full bg-ink-900 px-4 py-2.5 font-display text-[15px] font-extrabold text-white shadow-[0_4px_0_#000]">{s.cta} →</span>
            </Stage>
          </Link>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" role="tablist" aria-label="Choose a slide">
        {slides.map((s, i) => (
          <button key={s.title} type="button" role="tab" aria-selected={at === i} aria-label={`Show ${s.title}`} onClick={() => { setPaused(true); go(i); }} className={`h-2.5 rounded-full transition-all ${at === i ? "w-7 bg-coral-500" : "w-2.5 bg-ink-900/15"}`} />
        ))}
      </div>
    </section>
  );
}
