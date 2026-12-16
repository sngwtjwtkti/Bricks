/** Which real part shapes a model may draw (for loading them before drawing). */
import { extraParts, type Extra } from "./extras";
import { MINIFIG_GEO_PARTS } from "./figgeo";
import { geoFile } from "./partgeo";

export function modelGeoFiles(model: { elements: { part: string }[]; extras?: Extra[] }): string[] {
  const s = new Set<string>(model.elements.map((e) => e.part));
  for (const e of model.extras ?? []) {
    for (const p of extraParts(e)) s.add(p.part);
    if (e.t === "minifig") {
      for (const p of MINIFIG_GEO_PARTS) s.add(p);
      if (e.fig?.hair) s.add(e.fig.hair);
    }
  }
  const files = new Set<string>();
  for (const p of s) { const f = geoFile(p); if (f) files.add(f); }
  return [...files];
}
