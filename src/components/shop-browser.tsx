"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CHARACTERS, SET_GROUPS, SETS, type SetGroup } from "@/lib/shop";
import { IconGift, IconSearch } from "./icons";
import { CharacterCard, SetCard } from "./shop-cards";

type Group = "all" | SetGroup | "characters";
const GROUPS: [Group, string][] = [["all", "All"], ["adventure", "Adventure"], ["play", "Play sets"], ["detail", "Detail sets"], ["celebrate", "Celebrations"], ["characters", "Characters"]];

export default function ShopBrowser() {
  const params = useSearchParams();
  const router = useRouter();
  const g = params.get("group") as Group | null;
  const group: Group = g && GROUPS.some(([k]) => k === g) ? g : "all";
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (params.get("search")) input.current?.focus();
  }, [params]);

  const words = q.trim().toLowerCase();
  const sets = useMemo(() => SETS.filter((s) => (group === "all" || s.group === group) && (!words || `${s.name} ${s.prompt}`.toLowerCase().includes(words))), [group, words]);
  const chars = useMemo(() => CHARACTERS.filter((c) => (group === "all" || group === "characters") && (!words || `${c.name} ${c.blurb}`.toLowerCase().includes(words))), [group, words]);

  return (
    <div>
      <label className="flex items-center gap-2 rounded-full bg-white px-4 py-3 shadow-[0_10px_24px_-14px_rgba(120,72,20,0.45)] ring-1 ring-ink-900/5 focus-within:ring-4 focus-within:ring-wish-200">
        <IconSearch size={20} className="text-ink-400" />
        <span className="sr-only">Search the shop</span>
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search sets and characters" className="w-full bg-transparent text-[16px] font-semibold outline-none placeholder:text-ink-400" />
      </label>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {GROUPS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => router.replace(k === "all" ? "/shop" : `/shop?group=${k}`, { scroll: false })} aria-pressed={group === k} className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border-2 px-3.5 py-1.5 text-sm font-bold ${group === k ? "border-ink-900 bg-ink-900 text-white" : "border-ink-900/10 bg-white text-ink-800 hover:border-ink-900"}`}>
            {label}
          </button>
        ))}
        <Link href="/gift-cards" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-2 border-sun-400 bg-sun-400 px-3.5 py-1.5 text-sm font-bold text-ink-900"><IconGift size={16} /> Gift cards</Link>
      </div>

      {group !== "all" && group !== "characters" && <p className="mt-4 text-[15px] font-semibold text-ink-500">{SET_GROUPS[group].blurb}</p>}

      {sets.length > 0 && (
        <>
          {group === "all" && <h2 className="mt-6 text-[24px] text-ink-900">Sets</h2>}
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {sets.map((s) => <SetCard key={s.slug} set={s} wide />)}
          </div>
        </>
      )}
      {chars.length > 0 && (
        <>
          <h2 className="mt-8 text-[24px] text-ink-900">Characters</h2>
          <p className="mt-1 text-sm font-semibold text-ink-500">From old books and legends, and our own Wishbrick crew. Tap one to change its look.</p>
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {chars.map((c) => <CharacterCard key={c.id} id={c.id} name={c.name} spec={c.spec} cents={c.cents} wide />)}
          </div>
        </>
      )}
      {sets.length + chars.length === 0 && (
        <div className="plate mt-10 p-6 text-center">
          <p className="font-display text-xl font-semibold text-ink-900">Nothing called “{q}” yet</p>
          <p className="mt-1 text-sm text-ink-600">We can design it for you from scratch.</p>
          <Link href={`/create?q=${encodeURIComponent(q)}`} className="btn-brick mt-4 px-5 py-2.5">Design “{q.slice(0, 24)}”</Link>
        </div>
      )}
    </div>
  );
}
