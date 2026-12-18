"use client";
/**
 * The bag as a bottom sheet: it slides up over whatever page you're on, from the header's bag icon
 * and every time something is added. Close it with the X, a tap on the dimmed page, Escape or a
 * swipe down on the handle. /bag still works as a full page (links, Stripe's "back" button).
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bagCount, onOpenBag, useBag } from "./bag";
import BagView from "./bag-view";
import { StudType } from "./brand";
import { IconClose } from "./icons";

export default function BagSheet() {
  // the page the sheet was opened on: moving to another page (checkout, a link in the bag) closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  const n = bagCount(useBag());
  const mounted = openOn !== null && openOn === path;

  const close = () => {
    setShown(false);
    setDrag(0);
    setTimeout(() => setOpenOn(null), 260);
  };

  useEffect(
    () =>
      onOpenBag(() => {
        setShown(false);
        setDrag(0);
        setOpenOn(window.location.pathname);
        requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      }),
    [],
  );

  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    closeBtn.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", k);
    };
  }, [mounted]);

  if (!mounted) return null;
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Bag">
      <button type="button" aria-label="Close bag" onClick={close} className={`absolute inset-0 bg-ink-950/45 transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} />
      <section
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-[1.75rem] bg-cream shadow-[0_-18px_40px_-12px_rgba(13,16,34,0.45)] transition-transform duration-[250ms] ease-out"
        style={{ transform: shown ? `translateY(${drag}px)` : "translateY(100%)", transitionDuration: dragging ? "0ms" : undefined }}
        onClick={(e) => (e.target as HTMLElement).closest("a") && close()}
      >
        <div
          className="cursor-grab touch-none px-4 pb-2 pt-2.5"
          onPointerDown={(e) => {
            start.current = e.clientY;
            setDragging(true);
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => start.current !== null && setDrag(Math.max(0, e.clientY - start.current))}
          onPointerUp={() => {
            start.current = null;
            setDragging(false);
            if (drag > 110) close();
            else setDrag(0);
          }}
          onPointerCancel={() => {
            start.current = null;
            setDragging(false);
            setDrag(0);
          }}
        >
          <div className="mx-auto h-1.5 w-11 rounded-full bg-ink-900/20" aria-hidden />
          <div className="mt-2 flex items-center justify-between">
            <span className="flex items-baseline gap-2">
              <StudType as="h2" text="Bag" size={4} color="night" />
              {n > 0 && <span className="text-sm font-bold text-ink-500">{n} {n === 1 ? "item" : "items"}</span>}
            </span>
            <button ref={closeBtn} type="button" onClick={close} onPointerDown={(e) => e.stopPropagation()} className="grid h-10 w-10 place-items-center rounded-full text-ink-700 hover:bg-clay-100" aria-label="Close bag">
              <IconClose />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-1">
          <BagView />
        </div>
      </section>
    </div>
  );
}
