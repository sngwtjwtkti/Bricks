import { getViewer } from "@/lib/auth";
import { canEdit, loadDesign, presentDesign, startDesign } from "@/lib/designs";
import { ephemeralStore } from "@/lib/config";
import { getStore } from "@/lib/store";
import { errorResponse, json, readJson } from "@/lib/http";
import type { Tier } from "@/lib/engine/blueprint";

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const body = await readJson<{ prompt?: string; tier?: Tier; quality?: "standard" | "premium" }>(req);
    const viewer = await getViewer();
    const d = await startDesign({ prompt: String(body.prompt ?? ""), tier: body.tier, quality: body.quality }, viewer);
    if (ephemeralStore()) {
      // Demo mode on a serverless host: send the finished design back, because the next request may
      // reach a server instance that has never seen it.
      const found = await loadDesign(d.id);
      if (found) {
        const versions = await getStore().listVersions(d.id);
        const design = {
          ...presentDesign(found.design, found.version, { withModel: true }),
          shownVersion: found.version?.version ?? null,
          canEdit: canEdit(found.design, viewer),
          local: true,
          versions: versions.map((x) => ({ version: x.version, instruction: x.instruction, pieceCount: x.piece_count, createdAt: x.created_at, notes: x.notes })),
        };
        return json({ id: d.id, status: found.design.status, design }, 201);
      }
    }
    return json({ id: d.id, status: d.status }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
