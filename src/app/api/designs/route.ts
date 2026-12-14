import { getViewer } from "@/lib/auth";
import { startDesign } from "@/lib/designs";
import { errorResponse, json, readJson } from "@/lib/http";
import type { Tier } from "@/lib/engine/blueprint";

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const body = await readJson<{ prompt?: string; tier?: Tier; quality?: "standard" | "premium" }>(req);
    const viewer = await getViewer();
    const d = await startDesign({ prompt: String(body.prompt ?? ""), tier: body.tier, quality: body.quality }, viewer);
    return json({ id: d.id, status: d.status }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
