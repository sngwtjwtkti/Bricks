import { getViewer } from "@/lib/auth";
import { kitHeader } from "@/lib/kit";
import { getJob } from "@/lib/production/db";

/** waku_kit.h for this order's boards (staff only): save it next to waku_generated.h before flashing. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v.isAdmin) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const job = await getJob(id);
  if (!job?.identity) return new Response("Make the kit identity first.", { status: 404 });
  return new Response(kitHeader(job.identity), {
    headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": 'attachment; filename="waku_kit.h"', "cache-control": "no-store" },
  });
}
