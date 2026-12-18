import { apiActor, apiLife } from "@/lib/api";
import { errorResponse, json } from "@/lib/http";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/designs/[id]/life">) {
  try {
    const { id } = await ctx.params;
    const actor = await apiActor(req, "GET /v1/designs/:id/life");
    return json(await apiLife(actor, id, Number(new URL(req.url).searchParams.get("v")) || undefined));
  } catch (err) {
    return errorResponse(err);
  }
}
