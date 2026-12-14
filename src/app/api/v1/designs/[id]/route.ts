import { apiActor, apiGetDesign } from "@/lib/api";
import { errorResponse, json } from "@/lib/http";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/designs/[id]">) {
  try {
    const { id } = await ctx.params;
    const sp = new URL(req.url).searchParams;
    const actor = await apiActor(req, "GET /v1/designs/:id");
    return json(await apiGetDesign(actor, id, { version: Number(sp.get("v")) || undefined, withModel: sp.get("include") === "model" }));
  } catch (err) {
    return errorResponse(err);
  }
}
