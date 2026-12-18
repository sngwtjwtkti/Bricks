"use client";
/** The hero carousel with dots from the sketch. Swipe on a phone; it also moves on by itself. */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type Slide = { href: string; kicker: string; title: string; cta: string; image: string; bg: string; ink?: string };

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
      <div ref={row} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[1.8rem]">
        {slides.map((s, i) => (
          <Link key={s.title} href={s.href} aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}: ${s.title}`} className={`relative flex min-h-[300px] w-full shrink-0 snap-start flex-col justify-between overflow-hidden p-6 sm:min-h-[340px] ${s.bg} ${s.ink ?? "text-white"}`}>
            <div className="relative z-10 max-w-[70%]">
              <p className="text-xs font-extrabold uppercase tracking-wider opacity-80">{s.kicker}</p>
              <h2 className="mt-1 text-[28px] font-semibold leading-[1.05] sm:text-4xl">{s.title}</h2>
            </div>
            <span className="relative z-10 w-fit rounded-full bg-white px-4 py-2 font-display text-[15px] font-semibold text-ink-900 shadow-[0_3px_0_rgba(0,0,0,0.18)]">{s.cta}</span>
            <div className="absolute -bottom-3 -right-6 w-[60%] max-w-[420px] rotate-[-4deg] rounded-[1.4rem] bg-white p-2 shadow-xl">
              <Image src={s.image} alt="" width={720} height={540} className="h-auto w-full rounded-xl" priority={i === 0} sizes="(max-width: 640px) 72vw, 420px" />
            </div>
          </Link>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" role="tablist" aria-label="Choose a slide">
        {slides.map((s, i) => (
          <button key={s.title} type="button" role="tab" aria-selected={at === i} aria-label={`Show ${s.title}`} onClick={() => { setPaused(true); go(i); }} className={`h-2.5 rounded-full transition-all ${at === i ? "w-7 bg-ink-900" : "w-2.5 bg-ink-200"}`} />
        ))}
      </div>
    </section>
  );
}
