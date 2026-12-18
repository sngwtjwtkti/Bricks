import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { resolveKit } from "@/lib/play/kits";
import PlayKitView from "../play-kit";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/play/[kit]">) {
  const { kit } = await params;
  return { title: kit.startsWith("o-") || kit.startsWith("d-") ? "Play your kit" : "Play" };
}

/** One kit's controller: try it on the simulated set, or connect the real one. */
export default async function PlayKitPage({ params, searchParams }: PageProps<"/play/[kit]">) {
  const { kit } = await params;
  const sp = await searchParams;
  const found = await resolveKit(kit, await getViewer());
  if (!found) notFound();
  return <PlayKitView kit={found} startOn={sp.connect ? "connect" : "try"} />;
}
