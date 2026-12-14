import { apiActor, apiParts } from "@/lib/api";
import { errorResponse, json } from "@/lib/http";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/designs/[id]/parts">) {
  try {
    const { id } = await ctx.params;
    const actor = await apiActor(req, "GET /v1/designs/:id/parts");
    return json(await apiParts(actor, id, Number(new URL(req.url).searchParams.get("v")) || undefined));
  } catch (err) {
    return errorResponse(err);
  }
}
