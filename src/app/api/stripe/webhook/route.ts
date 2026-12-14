import { json } from "@/lib/http";
import { handleStripeEvent, stripe } from "@/lib/orders";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!process.env.STRIPE_SECRET_KEY || !secret) return json({ error: "Stripe is not configured" }, 503);
  const body = await req.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(body, req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return json({ error: "bad signature" }, 400);
  }
  await handleStripeEvent(event);
  return json({ received: true });
}
