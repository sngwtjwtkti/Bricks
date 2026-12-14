import { apiActor, apiEditDesign } from "@/lib/api";
import { errorResponse, json, readJson } from "@/lib/http";

export const maxDuration = 300;

export async function POST(req: Request, ctx: RouteContext<"/api/v1/designs/[id]/edits">) {
  try {
    const { id } = await ctx.params;
    const actor = await apiActor(req, "POST /v1/designs/:id/edits");
    const body = await readJson<{ instruction?: string }>(req);
    return json(await apiEditDesign(actor, id, body.instruction), 202);
  } catch (err) {
    return errorResponse(err);
  }
}
