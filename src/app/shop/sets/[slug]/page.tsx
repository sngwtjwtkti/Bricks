import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddButton, SetCard } from "@/components/shop-cards";
import { IconPencil } from "@/components/icons";
import { Stage, Tilt, type StageTone } from "@/components/brand";
import { KIT_PRICES, money } from "@/lib/pricing";
import { SET_GROUPS, SETS, setBySlug } from "@/lib/shop";

const STAGE_FOR: Record<string, StageTone> = { adventure: "meadow", play: "day", detail: "golden", celebrate: "golden" };

export const generateStaticParams = () => SETS.map((s) => ({ slug: s.slug }));

export async function generateMetadata({ params }: PageProps<"/shop/sets/[slug]">) {
  const s = setBySlug((await params).slug);
  return { title: s?.name ?? "Set" };
}

export default async function SetPage({ params }: PageProps<"/shop/sets/[slug]">) {
  const set = setBySlug((await params).slug);
  if (!set) notFound();
  const more = SETS.filter((s) => s.group === set.group && s.slug !== set.slug).concat(SETS.filter((s) => s.group !== set.group)).slice(0, 6);
  return (
    <div className="mx-auto w-full max-w-3xl pt-4">
      <div className="px-4">
        <Link href={`/shop?group=${set.group}`} className="text-sm font-extrabold text-ink-900 underline decoration-coral-500 decoration-2 underline-offset-4">← {SET_GROUPS[set.group].label}</Link>
        <div className="relative mt-3 overflow-hidden rounded-[2rem] shadow-[0_18px_40px_-18px_rgba(120,72,20,0.5)]">
          <Stage tone={STAGE_FOR[set.group]} className="aspect-[4/3.3]">
            <Image src={set.image} alt={set.name} width={960} height={720} className="absolute inset-x-0 bottom-[2%] h-auto w-full animate-bob" priority sizes="(max-width: 768px) 100vw, 720px" />
            <Tilt />
          </Stage>
          {set.tag && <span className="absolute left-4 top-4 z-10 -rotate-3 rounded-md bg-sun-400 px-2.5 py-1 font-display text-sm font-extrabold text-ink-900 shadow-[0_2px_0_var(--color-sun-600)]">{set.tag}</span>}
        </div>
        <h1 className="mt-5 text-[34px] leading-[1] text-ink-900">{set.name}</h1>
        <p className="mt-2 text-[15px] font-semibold text-ink-600">{set.pieces} pieces · {KIT_PRICES[set.tier].label} · printed instruction booklet</p>
        <div className="plate mt-4 flex items-center justify-between gap-3 p-4">
          <span className="font-display text-3xl text-ink-900">{money(set.cents)}</span>
          <span className="flex items-center gap-2 text-sm font-bold text-ink-600">Add to bag <AddButton item={{ kind: "set", slug: set.slug }} label={set.name} /></span>
        </div>
        <Link href={`/create?q=${encodeURIComponent(`${set.prompt}, but `)}`} className="btn-ghost mt-3 w-full justify-center py-3 font-display text-[16px] text-ink-900">
          <IconPencil size={18} /> Make it your own
        </Link>
        <p className="mt-4 text-sm text-ink-600">Designed by our free designer from one sentence: “{set.prompt}”. Every part is checked to exist in the colours shown, and a person checks each kit before it ships.</p>
      </div>
      <h2 className="mt-10 px-4 text-[26px] text-ink-900">More sets</h2>
      <div className="no-scrollbar snap-row mt-4 flex gap-4 overflow-x-auto px-4 pb-3">
        {more.map((s) => <SetCard key={s.slug} set={s} />)}
      </div>
    </div>
  );
}
