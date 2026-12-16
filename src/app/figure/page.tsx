import FigureBuilder from "@/components/figure-builder";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Your figure" };

export default function FigurePage() {
  return (
    <div className="stud-bg flex-1">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <p className="chip mb-4 text-sm text-wish-700"><span className="h-2.5 w-2.5 rounded-full bg-sun-400" /> New</p>
        <h1 className="text-4xl font-semibold text-ink-900 sm:text-5xl">Your figure</h1>
        <p className="mt-3 max-w-2xl text-lg text-ink-600">
          Build a figure of yourself, a friend or a character from an old story, or start from a photo. {BRAND.name} prints it to order and sends it with a display plate.
        </p>
        <div className="mt-10">
          <FigureBuilder />
        </div>
      </div>
    </div>
  );
}
