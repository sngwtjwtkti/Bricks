import { notFound } from "next/navigation";
import Studio, { type DesignData } from "@/components/studio";
import LocalDesign from "@/components/local-design";
import { getViewer } from "@/lib/auth";
import { ephemeralStore } from "@/lib/config";
import { canEdit, canView, loadDesign, presentDesign } from "@/lib/designs";
import { getStore } from "@/lib/store";

export async function generateMetadata({ params }: PageProps<"/d/[id]">) {
  const { id } = await params;
  const found = await loadDesign(id);
  return { title: found?.design.visibility !== "private" ? found?.design.title : "Your design" };
}

export default async function DesignPage({ params }: PageProps<"/d/[id]">) {
  const { id } = await params;
  const viewer = await getViewer();
  const found = await loadDesign(id);
  if (!found && ephemeralStore()) return <LocalDesign id={id} signedIn={!!viewer.userId} email={viewer.email} />;
  if (!found || !canView(found.design, viewer)) notFound();
  const versions = await getStore().listVersions(id);
  const initial = {
    ...presentDesign(found.design, found.version, { withModel: true }),
    shownVersion: found.version?.version ?? null,
    canEdit: canEdit(found.design, viewer),
    versions: versions.map((x) => ({ version: x.version, instruction: x.instruction, pieceCount: x.piece_count, createdAt: x.created_at, notes: x.notes })),
  } as DesignData;
  return <Studio initial={initial} signedIn={!!viewer.userId} email={viewer.email} />;
}
