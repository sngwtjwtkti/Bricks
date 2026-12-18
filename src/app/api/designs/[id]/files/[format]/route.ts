import { getViewer } from "@/lib/auth";
import { canView, loadDesign } from "@/lib/designs";
import { FORMATS, makeFile, slug, type Format } from "@/lib/files";
import { json } from "@/lib/http";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/designs/[id]/files/[format]">) {
  const { id, format } = await ctx.params;
  if (!(format in FORMATS)) return json({ error: { code: "bad_format", message: `Formats: ${Object.keys(FORMATS).join(", ")}` } }, 400);
  const v = Number(new URL(req.url).searchParams.get("v")) || undefined;
  const found = await loadDesign(id, v);
  if (!found || !found.version || !canView(found.design, await getViewer())) return json({ error: { code: "not_found", message: "Design not found." } }, 404);
  const f = FORMATS[format as Format];
  const body = await makeFile(found.version, format as Format, found.design.prompt, id);
  const name = format === "waku" ? "waku_generated.h" : `${slug(found.design.title)}-v${found.version.version}.${f.ext}`;
  return new Response(body as BodyInit, {
    headers: {
      "content-type": f.type,
      "content-disposition": `${format === "svg" ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "private, max-age=3600",
    },
  });
}
