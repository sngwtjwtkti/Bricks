import { apiActor } from "@/lib/api";
import { canView, DesignError, loadDesign } from "@/lib/designs";
import { FORMATS, makeFile, slug, type Format } from "@/lib/files";
import { errorResponse } from "@/lib/http";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/v1/designs/[id]/files/[format]">) {
  try {
    const { id, format } = await ctx.params;
    const actor = await apiActor(req, "GET /v1/designs/:id/files");
    if (!(format in FORMATS)) throw new DesignError(`Formats: ${Object.keys(FORMATS).join(", ")}`, 400, "bad_format");
    const found = await loadDesign(id, Number(new URL(req.url).searchParams.get("v")) || undefined);
    if (!found || !found.version || !canView(found.design, actor)) throw new DesignError("Design not found.", 404, "not_found");
    const f = FORMATS[format as Format];
    const body = await makeFile(found.version, format as Format, found.design.prompt, id);
    return new Response(body as BodyInit, {
      headers: { "content-type": f.type, "content-disposition": `attachment; filename="${format === "waku" ? "waku_generated.h" : `${slug(found.design.title)}-v${found.version.version}.${f.ext}`}"` },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
