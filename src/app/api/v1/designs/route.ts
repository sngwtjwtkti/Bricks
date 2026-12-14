import { apiActor, apiCreateDesign } from "@/lib/api";
import { errorResponse, json, readJson } from "@/lib/http";

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const actor = await apiActor(req, "POST /v1/designs");
    return json(await apiCreateDesign(actor, await readJson(req), "api"), 202);
  } catch (err) {
    return errorResponse(err);
  }
}
