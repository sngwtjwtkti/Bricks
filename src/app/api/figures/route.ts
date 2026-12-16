import { getViewer } from "@/lib/auth";
import { startFigure } from "@/lib/designs";
import { errorResponse, json, readJson } from "@/lib/http";

/** Saves a figure from the figure builder as a ready one-figure design. Takes the figure's look, never a photo. */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ figure?: unknown }>(req);
    const viewer = await getViewer();
    const d = await startFigure(body.figure, viewer);
    return json({ id: d.id, status: d.status }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
