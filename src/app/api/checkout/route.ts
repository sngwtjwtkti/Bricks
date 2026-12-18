import { getViewer } from "@/lib/auth";
import { errorResponse, json, readJson } from "@/lib/http";
import { createCheckout } from "@/lib/orders";

export async function POST(req: Request) {
  try {
    const body = await readJson<{ designId?: string; version?: number; country?: string; email?: string; alive?: boolean }>(req);
    const viewer = await getViewer();
    const { order, url } = await createCheckout({ designId: String(body.designId ?? ""), version: body.version, country: body.country, email: body.email, alive: body.alive === true }, viewer);
    return json({ orderId: order.id, url });
  } catch (err) {
    return errorResponse(err);
  }
}
