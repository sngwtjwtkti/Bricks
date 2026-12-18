import { StudType } from "@/components/brand";
import FigureBuilder from "@/components/figure-builder";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Your figure" };

export default function FigurePage() {
  return (
    <div className="flex-1">
      <div className="mx-auto max-w-7xl px-4 py-8">
        <p className="mb-4 inline-block -rotate-3 rounded-md bg-sun-400 px-2.5 py-1 font-display text-sm font-extrabold text-ink-900 shadow-[0_2px_0_var(--color-sun-600)]">New</p>
        <StudType as="h1" text="Your figure" size={5} color="night" />
        <p className="mt-4 max-w-2xl text-lg text-ink-600">
          Build a figure of yourself, a friend or a character from an old story, or start from a photo. {BRAND.name} prints it to order and sends it with a display plate.
        </p>
        <div className="mt-10">
          <FigureBuilder />
        </div>
      </div>
    </div>
  );
}
