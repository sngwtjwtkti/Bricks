import { getViewer } from "@/lib/auth";
import { getPo } from "@/lib/production/db";
import { poToBrickLinkXml, poToCsv } from "@/lib/production/purchasing";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v.isAdmin) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const po = await getPo(id);
  if (!po) return new Response("Not found", { status: 404 });
  const xml = new URL(req.url).searchParams.get("f") === "xml";
  return new Response(xml ? poToBrickLinkXml(po) : poToCsv(po), {
    headers: {
      "content-type": xml ? "application/xml" : "text/csv",
      "content-disposition": `attachment; filename="${po.number}.${xml ? "xml" : "csv"}"`,
    },
  });
}
