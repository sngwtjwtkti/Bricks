import { apiActor, apiOrderStatus } from "@/lib/api";
import { errorResponse, json } from "@/lib/http";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/orders/[id]">) {
  try {
    const { id } = await ctx.params;
    const actor = await apiActor(req, "GET /v1/orders/:id");
    return json(await apiOrderStatus(actor, id));
  } catch (err) {
    return errorResponse(err);
  }
}
