"use client";
/** Product cards from the sketch: a picture tile with a round + under it that drops the item in the bag. */
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { FigureSpec } from "@/lib/figure";
import { money } from "@/lib/pricing";
import { lookParam, type ShopSet } from "@/lib/shop";
import { addToBag, type BagLine } from "./bag";
import { IconCheck, IconPlus } from "./icons";

// three.js loads only in the browser; the flat drawing shows until the 3D still is ready
const FigureStill = dynamic(() => import("./figure-render").then((m) => m.FigureStill), { ssr: false, loading: () => null });

type NewItem = Parameters<typeof addToBag>[0];

export function AddButton({ item, label, className = "" }: { item: NewItem; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Add ${label} to bag`}
      onClick={(e) => {
        e.preventDefault();
        if (addToBag(item)) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        } else window.dispatchEvent(new CustomEvent("wb:toast", { detail: "Your bag is full" }));
      }}
      className={`grid h-11 w-11 place-items-center rounded-full border-2 transition active:scale-95 ${done ? "border-mint-500 bg-mint-500 text-white" : "border-ink-900 bg-white text-ink-900 shadow-[0_3px_0_var(--color-ink-900)] hover:bg-sun-300"} ${className}`}
    >
      {done ? <IconCheck size={20} /> : <IconPlus size={20} />}
    </button>
  );
}

export function SetCard({ set, wide = false }: { set: ShopSet; wide?: boolean }) {
  return (
    <div className={`flex shrink-0 flex-col ${wide ? "w-full" : "w-[72vw] max-w-[260px]"}`}>
      <Link href={`/shop/sets/${set.slug}`} className="group relative block overflow-hidden rounded-[1.4rem] border-2 border-ink-100 bg-white shadow-[0_5px_0_var(--color-ink-100)]">
        <Image src={set.image} alt={set.name} width={720} height={540} className="aspect-[4/3] h-auto w-full object-contain transition group-hover:scale-[1.03]" sizes="(max-width: 640px) 72vw, 260px" />
        {set.tag && <span className="absolute left-3 top-3 rounded-full bg-sun-400 px-2.5 py-0.5 text-xs font-extrabold text-ink-900">{set.tag}</span>}
      </Link>
      <div className="mt-2.5 flex items-start gap-2 px-1">
        <Link href={`/shop/sets/${set.slug}`} className="min-w-0 flex-1">
          <p className="truncate font-display text-[17px] font-semibold text-ink-900">{set.name}</p>
          <p className="text-sm font-bold text-ink-500">{set.pieces} pcs · <span className="text-ink-900">{money(set.cents)}</span></p>
        </Link>
        <AddButton item={{ kind: "set", slug: set.slug }} label={set.name} />
      </div>
    </div>
  );
}

export function CharacterCard({ id, name, spec, cents, wide = false }: { id: string; name: string; spec: FigureSpec; cents: number; wide?: boolean }) {
  return (
    <div className={`flex shrink-0 flex-col ${wide ? "w-full" : "w-[42vw] max-w-[180px]"}`}>
      <Link href={`/figure?look=${lookParam(spec)}`} className="relative grid aspect-[4/5] place-items-center overflow-hidden rounded-[1.4rem] border-2 border-ink-100 bg-gradient-to-b from-wish-50 to-white shadow-[0_5px_0_var(--color-ink-100)]">
        <StillOrFlat spec={spec} size={140} />
      </Link>
      <div className="mt-2.5 flex items-start gap-2 px-1">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[16px] font-semibold text-ink-900">{name}</p>
          <p className="text-sm font-bold text-ink-900">{money(cents)}</p>
        </div>
        <AddButton item={{ kind: "character", id }} label={name} />
      </div>
    </div>
  );
}

/** The 3D still where the device has WebGL (FigureStill shows the flat drawing until it is ready). */
export function StillOrFlat({ spec, size }: { spec: FigureSpec; size: number }) {
  return (
    <span className="grid place-items-center" style={{ width: size, height: size * 1.25 }}>
      <FigureStill spec={spec} size={size} />
    </span>
  );
}

export type { BagLine };
