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
import { Stage, Tilt } from "./brand";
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
      className={`grid h-11 w-11 place-items-center rounded-full border-2 transition active:scale-95 ${done ? "border-mint-500 bg-mint-500 text-white" : "border-ink-900 bg-ink-900 text-white shadow-[0_3px_0_#000] hover:border-coral-500 hover:bg-coral-500"} ${className}`}
    >
      {done ? <IconCheck size={20} /> : <IconPlus size={20} />}
    </button>
  );
}

export function SetCard({ set, wide = false }: { set: ShopSet; wide?: boolean }) {
  return (
    <div className={`flex shrink-0 flex-col ${wide ? "w-full" : "w-[72vw] max-w-[260px]"}`}>
      <Link href={`/shop/sets/${set.slug}`} className="group relative block overflow-hidden rounded-[1.5rem] shadow-[0_12px_28px_-14px_rgba(120,72,20,0.45)]">
        <Stage className="aspect-[4/3.4]">
          <Image src={set.image} alt={set.name} width={960} height={720} className="absolute inset-x-0 bottom-[2%] h-auto w-full transition duration-300 group-hover:-translate-y-1 group-hover:scale-[1.04]" sizes="(max-width: 640px) 72vw, 260px" />
          <Tilt />
        </Stage>
        {set.tag && <span className="absolute left-3 top-3 z-10 -rotate-3 rounded-md bg-sun-400 px-2 py-0.5 font-display text-xs font-extrabold text-ink-900 shadow-[0_2px_0_var(--color-sun-600)]">{set.tag}</span>}
      </Link>
      <div className="mt-2.5 flex items-start gap-2 px-1">
        <Link href={`/shop/sets/${set.slug}`} className="min-w-0 flex-1">
          <p className="truncate font-display text-[18px] text-ink-900">{set.name}</p>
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
      <Link href={`/figure?look=${lookParam(spec)}`} className="relative block overflow-hidden rounded-[1.5rem] shadow-[0_12px_28px_-14px_rgba(120,72,20,0.45)]">
        <Stage tone="golden" className="grid aspect-[4/5] place-items-center">
          <span className="grid h-full place-items-center"><StillOrFlat spec={spec} size={140} /></span>
        </Stage>
      </Link>
      <div className="mt-2.5 flex items-start gap-2 px-1">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[17px] text-ink-900">{name}</p>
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
