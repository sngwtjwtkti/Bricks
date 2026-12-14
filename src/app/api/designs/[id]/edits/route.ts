import { getViewer } from "@/lib/auth";
import { canEdit, DesignError, startEdit } from "@/lib/designs";
import { errorResponse, json, readJson } from "@/lib/http";
import { getStore } from "@/lib/store";

export const maxDuration = 300;

export async function POST(req: Request, ctx: RouteContext<"/api/designs/[id]/edits">) {
  try {
    const { id } = await ctx.params;
    const viewer = await getViewer();
    const d = await getStore().getDesign(id);
    if (!d || !canEdit(d, viewer)) throw new DesignError("Design not found.", 404, "not_found");
    const body = await readJson<{ instruction?: string }>(req);
    const job = await startEdit(d, String(body.instruction ?? ""), viewer);
    return json({ jobId: job.id, status: "queued" }, 202);
  } catch (err) {
    return errorResponse(err);
  }
}
