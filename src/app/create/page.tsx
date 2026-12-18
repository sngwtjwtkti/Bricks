import Image from "next/image";
import DescribeBox from "@/components/describe-box";
import gallery from "@/lib/gallery.json";

export const metadata = { title: "Create" };

/** The app's create screen from the sketch: logo, the describe box with + / mic / send, idea chips. */
export default async function CreatePage({ searchParams }: PageProps<"/create">) {
  const q = (await searchParams).q;
  const initial = typeof q === "string" ? q.slice(0, 500) : "";
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <h1 className="text-center text-[28px] font-semibold leading-tight text-ink-900">What should we build?</h1>
      <p className="mb-5 mt-1 text-center text-[15px] font-semibold text-ink-500">Describe anything. Designing is free.</p>
      <DescribeBox initial={initial} />
      <h2 className="mt-10 text-sm font-extrabold uppercase tracking-wide text-ink-500">Made from one sentence</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {gallery.slice(0, 4).map((g) => (
          <figure key={g.slug} className="overflow-hidden rounded-2xl bg-white ring-2 ring-ink-100">
            <Image src={`/gallery/${g.slug}.png`} alt={g.title} width={720} height={540} className="h-auto w-full" sizes="50vw" />
            <figcaption className="line-clamp-2 px-3 pb-3 pt-1 text-xs font-bold text-ink-600">“{g.prompt}”</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
