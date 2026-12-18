import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddButton, SetCard } from "@/components/shop-cards";
import { IconPencil } from "@/components/icons";
import { KIT_PRICES, money } from "@/lib/pricing";
import { SET_GROUPS, SETS, setBySlug } from "@/lib/shop";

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
        <Link href={`/shop?group=${set.group}`} className="text-sm font-extrabold text-wish-700">← {SET_GROUPS[set.group].label}</Link>
        <div className="relative mt-3 overflow-hidden rounded-[1.8rem] border-2 border-ink-100 bg-white shadow-[0_6px_0_var(--color-ink-100)]">
          <Image src={set.image} alt={set.name} width={720} height={540} className="h-auto w-full" priority sizes="(max-width: 768px) 100vw, 720px" />
          {set.tag && <span className="absolute left-4 top-4 rounded-full bg-sun-400 px-3 py-1 text-sm font-extrabold text-ink-900">{set.tag}</span>}
        </div>
        <h1 className="mt-5 text-[30px] font-semibold leading-tight text-ink-900">{set.name}</h1>
        <p className="mt-1 text-[15px] font-semibold text-ink-500">{set.pieces} pieces · {KIT_PRICES[set.tier].label} · printed instruction booklet</p>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-2 ring-ink-100">
          <span className="font-display text-3xl font-semibold text-ink-900">{money(set.cents)}</span>
          <span className="flex items-center gap-2 text-sm font-bold text-ink-600">Add to bag <AddButton item={{ kind: "set", slug: set.slug }} label={set.name} /></span>
        </div>
        <Link href={`/create?q=${encodeURIComponent(`${set.prompt}, but `)}`} className="btn-ghost mt-3 w-full justify-center py-3 font-display text-[16px] font-semibold text-ink-900">
          <IconPencil size={18} /> Make it your own
        </Link>
        <p className="mt-4 text-sm text-ink-600">Designed by our free designer from one sentence: “{set.prompt}”. Every part is checked to exist in the colours shown, and a person checks each kit before it ships.</p>
      </div>
      <h2 className="mt-10 px-4 text-[22px] font-semibold text-ink-900">More sets</h2>
      <div className="no-scrollbar snap-row mt-4 flex gap-4 overflow-x-auto px-4 pb-3">
        {more.map((s) => <SetCard key={s.slug} set={s} />)}
      </div>
    </div>
  );
}
