import { apiActor, apiOrder } from "@/lib/api";
import { errorResponse, json, readJson } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const actor = await apiActor(req, "POST /v1/orders");
    return json(await apiOrder(actor, await readJson(req)), 201);
  } catch (err) {
    return errorResponse(err);
  }
}
