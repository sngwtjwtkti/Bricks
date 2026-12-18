import Image from "next/image";
import { Stage, StudType, Tilt } from "@/components/brand";
import DescribeBox from "@/components/describe-box";
import gallery from "@/lib/gallery.json";

export const metadata = { title: "Create" };

/** The app's create screen from the sketch: logo, the describe box with + / mic / send, idea chips. */
export default async function CreatePage({ searchParams }: PageProps<"/create">) {
  const q = (await searchParams).q;
  const initial = typeof q === "string" ? q.slice(0, 500) : "";
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <StudType as="h1" text={"What shall\nwe build?"} size={4.6} className="mx-auto block w-fit" />
      <p className="mb-5 mt-4 text-center text-[16px] font-semibold text-ink-600">Describe anything. Designing is free.</p>
      <DescribeBox initial={initial} />
      <h2 className="eyebrow mt-10 text-ink-500">Made from one sentence</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {gallery.slice(0, 4).map((g) => (
          <figure key={g.slug} className="plate overflow-hidden">
            <Stage className="aspect-[4/3.2]"><Image src={`/gallery/${g.slug}.png`} alt={g.title} width={960} height={720} className="absolute inset-x-0 bottom-0 h-auto w-full" sizes="50vw" /><Tilt /></Stage>
            <figcaption className="line-clamp-2 px-3 pb-3 pt-2 text-xs font-bold text-ink-600">“{g.prompt}”</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
