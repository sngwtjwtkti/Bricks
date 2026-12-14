import { apiActor, apiQuote } from "@/lib/api";
import { errorResponse, json, readJson } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const actor = await apiActor(req, "POST /v1/quotes");
    return json(await apiQuote(actor, await readJson(req)));
  } catch (err) {
    return errorResponse(err);
  }
}
