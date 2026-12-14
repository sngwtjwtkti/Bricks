/** Sample models for the landing page, built once per server instance (a few milliseconds each). */
import { buildModel } from "./engine/build";
import { drawingToSvg, renderModel } from "./engine/render";
import { SAMPLES, templateBlueprint } from "./engine/templates";

let cache: { slug: string; prompt: string; title: string; pieces: number; svg: string }[] | null = null;

export function sampleGallery() {
  if (!cache) {
    const extra = [
      { slug: "rocket", prompt: "A white rocket with red fins", tier: "small" as const },
      { slug: "castle", prompt: "A gray castle with towers", tier: "medium" as const },
      { slug: "dog", prompt: "A brown dog", tier: "medium" as const },
    ];
    cache = [...SAMPLES, ...extra].map((s) => {
      const m = buildModel(templateBlueprint(s.prompt, s.tier), s.tier);
      return { slug: s.slug, prompt: s.prompt, title: m.title, pieces: m.pieceCount, svg: drawingToSvg(renderModel(m.elements, { scale: 12, baseplate: m.baseplate }), { strokeWidth: 0.7 }) };
    });
  }
  return cache;
}
