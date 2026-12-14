import { getViewer } from "@/lib/auth";
import { canEdit, canView, DesignError, loadDesign, nudgeDesign, presentDesign } from "@/lib/designs";
import { errorResponse, json, readJson } from "@/lib/http";
import { getStore } from "@/lib/store";

export async function GET(req: Request, ctx: RouteContext<"/api/designs/[id]">) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const v = Number(url.searchParams.get("v")) || undefined;
  const found = await loadDesign(id, v);
  const viewer = await getViewer();
  if (!found || !canView(found.design, viewer)) return json({ error: { code: "not_found", message: "Design not found." } }, 404);
  if (found.design.status === "queued") await nudgeDesign(id);
  const versions = await getStore().listVersions(id);
  return json({
    ...presentDesign(found.design, found.version, { withModel: url.searchParams.get("model") === "1" }),
    shownVersion: found.version?.version ?? null,
    canEdit: canEdit(found.design, viewer),
    versions: versions.map((x) => ({ version: x.version, instruction: x.instruction, pieceCount: x.piece_count, createdAt: x.created_at, notes: x.notes })),
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/designs/[id]">) {
  try {
    const { id } = await ctx.params;
    const viewer = await getViewer();
    const d = await getStore().getDesign(id);
    if (!d || !canEdit(d, viewer)) throw new DesignError("Design not found.", 404, "not_found");
    const body = await readJson<{ visibility?: string }>(req);
    if (body.visibility && !["private", "unlisted", "public"].includes(body.visibility)) throw new DesignError("Unknown visibility.");
    const out = await getStore().updateDesign(id, body.visibility ? { visibility: body.visibility as "private" } : {});
    return json({ id, visibility: out?.visibility });
  } catch (err) {
    return errorResponse(err);
  }
}
