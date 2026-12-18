/** Downloadable files for a design version. */
import { BRAND, SITE_URL } from "./brand";
import { makeBooklet } from "./engine/booklet";
import { loadModelGeos } from "./engine/partgeo-node";
import { toBrickLinkXml, toCsv, toLdr } from "./engine/export";
import { drawingToSvg, renderModel } from "./engine/render";
import { firmwareHeader, planLife } from "./life/plan";
import { kitGuide } from "./life/guide";
import type { VersionRow } from "./store";

export const FORMATS = {
  pdf: { type: "application/pdf", ext: "pdf", label: "Instruction booklet (PDF)" },
  ldr: { type: "text/plain; charset=utf-8", ext: "ldr", label: "LDraw model (.ldr), opens in Studio and LeoCAD" },
  csv: { type: "text/csv; charset=utf-8", ext: "csv", label: "Parts list (CSV)" },
  xml: { type: "application/xml; charset=utf-8", ext: "xml", label: "BrickLink wanted list (XML)" },
  svg: { type: "image/svg+xml", ext: "svg", label: "Picture (SVG)" },
  life: { type: "application/json; charset=utf-8", ext: "life.json", label: "Bring to life plan: electronics, wiring and game (JSON)" },
  waku: { type: "text/x-c; charset=utf-8", ext: "h", label: "Firmware set file (waku_generated.h) for WAKU Engine v0" },
  guide: { type: "text/markdown; charset=utf-8", ext: "guide.md", label: "Living kit guide: boards, wiring hole by hole, build steps, parts (Markdown)" },
} as const;
export type Format = keyof typeof FORMATS;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "design";

export function renderSvg(v: Pick<VersionRow, "model">, scale = 14) {
  return drawingToSvg(renderModel(v.model.elements, { scale, baseplate: v.model.baseplate }), { strokeWidth: 0.8 });
}

export async function makeFile(v: VersionRow, format: Format, prompt: string, designId: string): Promise<Uint8Array | string> {
  switch (format) {
    case "pdf":
      loadModelGeos(v.model); // draw every part from its real shape
      return makeBooklet(v.model, { prompt, brand: BRAND.name, url: `${SITE_URL}/d/${designId}` });
    case "ldr":
      return toLdr(v.model, BRAND.name);
    case "csv":
      return toCsv(v.model);
    case "xml":
      return toBrickLinkXml(v.model);
    case "svg":
      return renderSvg(v);
    case "life":
      return JSON.stringify(planLife(v.model, prompt), null, 2);
    case "waku":
      return firmwareHeader(planLife(v.model, prompt));
    case "guide":
      return kitGuide(planLife(v.model, prompt), prompt);
  }
}
