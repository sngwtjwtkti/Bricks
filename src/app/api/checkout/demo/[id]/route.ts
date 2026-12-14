import { getViewer } from "@/lib/auth";
import { errorResponse, json, readJson } from "@/lib/http";
import { canSeeOrder, demoCheckoutAllowed, markPaid } from "@/lib/orders";
import { getStore } from "@/lib/store";

/** Test checkout for demo mode only (no Stripe key): marks the order paid without any money. */
export async function POST(req: Request, ctx: RouteContext<"/api/checkout/demo/[id]">) {
  try {
    if (!demoCheckoutAllowed()) return json({ error: { code: "off", message: "Test checkout is off because real payments are switched on." } }, 403);
    const { id } = await ctx.params;
    const viewer = await getViewer();
    const order = await getStore().getOrder(id);
    if (!order || !canSeeOrder(order, viewer)) return json({ error: { code: "not_found", message: "Order not found." } }, 404);
    const body = await readJson<{ email?: string; name?: string; line1?: string; city?: string; postal_code?: string }>(req);
    const updated = await markPaid(order, {
      email: body.email || order.email,
      address: { name: body.name, line1: body.line1, city: body.city, postal_code: body.postal_code, country: order.country },
      actor: "test-checkout",
    });
    return json({ ok: true, status: updated.status });
  } catch (err) {
    return errorResponse(err);
  }
}
