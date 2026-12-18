/**
 * Orders: checkout, payment, staff review and supplier hand-off.
 * Every paid order waits in "in_review" until staff approve it in the admin pages; only then is it
 * sent to the supplier. Nothing is ever sent to a supplier automatically.
 */
import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import { BRAND, SITE_URL } from "./brand";
import { adminEmails, config, demoMode } from "./config";
import { canView, DesignError, loadDesign, type Actor } from "./designs";
import { emails, sendEmail } from "./email";
import { partsList } from "./engine/build";
import { checkKit, isAlive } from "./kit/check";
import { planLife, type LifePlan } from "./life/plan";
import { KIT_PRICES, lifeAddOnCents, money, quote, SHIP_COUNTRIES, shippingFor } from "./pricing";
import { FIGURE_PRICE_CENTS, figureSpecFromNotes } from "./figure";
import { getStore, type OrderRow, type OrderStatus } from "./store";
import { getSupplier } from "./suppliers";

let stripeClient: Stripe | null = null;
export function stripe() {
  if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY!);
  return stripeClient;
}

export const demoCheckoutAllowed = () => !config.stripe && (demoMode() || process.env.ALLOW_DEMO_CHECKOUT === "1");

const orderNumber = () => `WB-${randomBytes(4).toString("hex").toUpperCase().slice(0, 6)}`;

type Buyer = Actor & { email?: string | null };

/** Checks a design can be ordered, prices it and saves a pending order (no payment yet). */
async function prepareOrder(input: { designId: string; version?: number; country: string; email?: string | null; shippingCents?: number; alive?: boolean }, actor: Buyer) {
  const found = await loadDesign(input.designId, input.version);
  if (!found || !canView(found.design, actor)) throw new DesignError("Design not found.", 404, "not_found");
  const { design, version } = found;
  if (!version || design.status !== "ready") throw new DesignError("The design isn't ready yet.", 409, "not_ready");
  const country = input.country;
  if (!SHIP_COUNTRIES.includes(country)) throw new DesignError("We don't ship to that country yet.", 422, "country");
  const figure = figureSpecFromNotes(version.notes);
  let life: LifePlan | null = null;
  if (input.alive && !figure) {
    life = planLife(version.model, design.prompt ?? design.title);
    if (!isAlive(life)) throw new DesignError("Nothing in this design can be brought to life yet. Order the kit on its own, or add something that moves or lights up.", 422, "nothing_alive");
    // never sell a living kit the boards or the controller can't run (contract limits: pins, ports, rules)
    const problems = checkKit(life);
    if (problems.length) {
      console.error("living kit plan failed its check", design.id, problems);
      throw new DesignError("The electronics plan for this design needs a fix before it can be ordered alive. Order the kit on its own for now; we've been told.", 422, "life_plan_invalid");
    }
  }
  const lifeCents = life ? lifeAddOnCents(life.electronicsUsd) : 0;
  const base = quote(version.piece_count, country, lifeCents);
  // a custom figure is one printed figure on a display plate, priced on its own
  let q = figure && base ? { ...base, kitCents: FIGURE_PRICE_CENTS, lifeCents: 0, totalCents: FIGURE_PRICE_CENTS + base.shippingCents } : base;
  if (q && input.shippingCents !== undefined) q = { ...q, shippingCents: input.shippingCents, totalCents: q.kitCents + q.lifeCents + input.shippingCents };
  const itemLabel = figure ? "Custom printed figure" : q ? KIT_PRICES[q.tier].label : "";
  if (!q) throw new DesignError(`This design has ${version.piece_count} pieces, more than our largest kit (${KIT_PRICES.large.maxPieces}). Ask for a smaller version in the chat.`, 422, "too_big");
  if (!config.stripe && !demoCheckoutAllowed()) throw new DesignError("Checkout isn't switched on yet.", 503, "checkout_off");

  const store = getStore();
  const order = await store.createOrder({
    number: orderNumber(),
    user_id: actor.userId,
    guest_id: actor.userId ? null : actor.guestId,
    email: input.email || actor.email || null,
    design_id: design.id,
    version: version.version,
    title: design.title,
    tier: q.tier,
    piece_count: version.piece_count,
    kit_cents: q.kitCents,
    life_cents: q.lifeCents,
    life_plan: life,
    shipping_cents: q.shippingCents,
    tax_cents: 0,
    total_cents: q.totalCents,
    currency: q.currency,
    country,
    shipping_address: null,
    stripe_session_id: null,
    stripe_payment_intent: null,
    supplier: null,
    supplier_order_id: null,
    supplier_status: null,
    tracking_url: null,
    staff_notes: null,
    status: "pending_payment",
    paid_at: null,
  });
  await store.addOrderEvent({ order_id: order.id, kind: "created", message: `Checkout started (${itemLabel}${life ? `, alive with ${life.nodes.length} electronic parts for ${money(q.lifeCents)}` : ""}, ${country}).`, actor: actor.userId ?? "guest" });
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      quantity: 1,
      price_data: {
        currency: q.currency,
        unit_amount: q.kitCents,
        product_data: figure
          ? { name: `${BRAND.name} custom figure: ${figure.name}`, description: "One custom printed figure with a display plate" }
          : { name: `${BRAND.name} ${KIT_PRICES[q.tier].label}: ${design.title}`, description: `${version.piece_count} pieces with a printed instruction booklet` },
      },
    },
  ];
  if (life)
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: q.currency,
        unit_amount: q.lifeCents,
        product_data: { name: `Make it alive: ${design.title}`, description: `${life.nodes.length} electronic parts, tested, labelled and loaded with this set's code. Your phone is the controller.` },
      },
    });
  return { order, design, version, q, lineItems, life };
}

export async function createCheckout(input: { designId: string; version?: number; country?: string; email?: string | null; alive?: boolean }, actor: Buyer) {
  const country = (input.country || "US").toUpperCase();
  const { order, design, version, q, lineItems, life } = await prepareOrder({ designId: input.designId, version: input.version, country, email: input.email, alive: input.alive }, actor);
  const store = getStore();
  if (!config.stripe) return { order, url: `/checkout/demo/${order.id}` };

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    client_reference_id: order.id,
    customer_email: order.email ?? undefined,
    line_items: lineItems,
    shipping_address_collection: { allowed_countries: SHIP_COUNTRIES as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] },
    shipping_options: [{ shipping_rate_data: { display_name: "Standard shipping", type: "fixed_amount", fixed_amount: { amount: q.shippingCents, currency: q.currency } } }],
    automatic_tax: { enabled: process.env.STRIPE_TAX === "1" },
    metadata: { order_id: order.id, design_id: design.id, version: String(version.version), alive: life ? "1" : "0" },
    success_url: `${SITE_URL}/orders/${order.id}?paid=1`,
    cancel_url: `${SITE_URL}/d/${design.id}?checkout=cancelled`,
  });
  await store.updateOrder(order.id, { stripe_session_id: session.id });
  return { order, url: session.url! };
}

/**
 * A whole bag in one payment: one order per kit or figure (so staff review and supplier hand-off work
 * as before), shipping charged once on the first order, one Stripe session. The other orders are
 * listed in the session's metadata so the webhook marks them all paid.
 */
export async function createBagCheckout(items: (string | { designId: string; alive?: boolean })[], input: { country?: string; email?: string | null }, actor: Buyer) {
  const list = items.map((it) => (typeof it === "string" ? { designId: it, alive: false } : { designId: it.designId, alive: !!it.alive }));
  const designIds = list.map((it) => it.designId);
  if (!designIds.length) throw new DesignError("Your bag is empty.", 422, "empty");
  if (designIds.length > BAG_MAX_ITEMS) throw new DesignError(`One checkout takes up to ${BAG_MAX_ITEMS} items.`, 422, "too_many");
  const country = (input.country || "US").toUpperCase();
  const shipping = shippingFor(country);
  const prepared = [];
  for (const [i, id] of designIds.entries()) prepared.push(await prepareOrder({ designId: id, country, email: input.email, shippingCents: i === 0 ? shipping : 0, alive: list[i].alive }, actor));
  const ids = prepared.map((p) => p.order.id);
  const first = prepared[0].order;
  if (!config.stripe) return { orders: prepared.map((p) => p.order), url: ids.length === 1 ? `/checkout/demo/${first.id}` : `/checkout/demo/${first.id}?bag=${ids.join(",")}` };

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    client_reference_id: first.id,
    customer_email: first.email ?? undefined,
    line_items: prepared.flatMap((p) => p.lineItems),
    shipping_address_collection: { allowed_countries: SHIP_COUNTRIES as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] },
    shipping_options: [{ shipping_rate_data: { display_name: "Standard shipping", type: "fixed_amount", fixed_amount: { amount: shipping, currency: "usd" } } }],
    automatic_tax: { enabled: process.env.STRIPE_TAX === "1" },
    metadata: { order_id: first.id, order_ids: ids.join(",") },
    success_url: `${SITE_URL}/mine?paid=1`,
    cancel_url: `${SITE_URL}/bag?checkout=cancelled`,
  });
  await getStore().updateOrder(first.id, { stripe_session_id: session.id });
  return { orders: prepared.map((p) => p.order), url: session.url! };
}

export const BAG_MAX_ITEMS = 12;

export async function markPaid(
  order: OrderRow,
  info: { paymentIntent?: string | null; email?: string | null; address?: OrderRow["shipping_address"]; taxCents?: number; totalCents?: number; actor: string },
) {
  if (order.status !== "pending_payment") return order;
  const store = getStore();
  const updated = (await store.updateOrder(order.id, {
    status: "in_review",
    paid_at: new Date().toISOString(),
    stripe_payment_intent: info.paymentIntent ?? null,
    email: info.email ?? order.email,
    shipping_address: info.address ?? order.shipping_address,
    tax_cents: info.taxCents ?? 0,
    total_cents: info.totalCents ?? order.total_cents,
  }))!;
  await store.addOrderEvent({ order_id: order.id, kind: "paid", message: "Payment received. Waiting for staff review.", actor: info.actor });
  if (updated.email) {
    const m = emails.orderPaid(updated);
    await sendEmail(updated.email, m.subject, m.html);
  }
  for (const a of adminEmails()) {
    const m = emails.staffNewOrder(updated);
    await sendEmail(a, m.subject, m.html);
  }
  return updated;
}

/** Stripe webhook: checkout.session.completed marks the order paid. */
export async function handleStripeEvent(event: Stripe.Event) {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return;
  const s = event.data.object as Stripe.Checkout.Session;
  if (s.payment_status !== "paid") return;
  const store = getStore();
  const order = (await store.getOrderByStripeSession(s.id)) ?? (s.metadata?.order_id ? await store.getOrder(s.metadata.order_id) : null);
  if (!order) return;
  const ship = s.collected_information?.shipping_details;
  const addr = ship?.address;
  await markPaid(order, {
    paymentIntent: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id,
    email: s.customer_details?.email,
    address: addr ? { name: ship?.name ?? undefined, line1: addr.line1 ?? undefined, line2: addr.line2 ?? undefined, city: addr.city ?? undefined, state: addr.state ?? undefined, postal_code: addr.postal_code ?? undefined, country: addr.country ?? undefined } : null,
    taxCents: s.total_details?.amount_tax ?? 0,
    // a bag's session total covers every order in it, so the first order keeps its own total plus the tax
    totalCents: s.metadata?.order_ids ? order.total_cents + (s.total_details?.amount_tax ?? 0) : (s.amount_total ?? undefined),
    actor: "stripe",
  });
  // the rest of a bag paid in the same session (shipping and tax sit on the first order)
  for (const id of (s.metadata?.order_ids ?? "").split(",").filter((x) => x && x !== order.id)) {
    const o = await store.getOrder(id);
    if (o) await markPaid(o, { paymentIntent: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id, email: s.customer_details?.email, address: addr ? { name: ship?.name ?? undefined, line1: addr.line1 ?? undefined, line2: addr.line2 ?? undefined, city: addr.city ?? undefined, state: addr.state ?? undefined, postal_code: addr.postal_code ?? undefined, country: addr.country ?? undefined } : null, actor: "stripe" });
  }
}

// ---------- staff actions ----------

const ALLOWED: Record<string, OrderStatus[]> = {
  approve: ["in_review", "on_hold"],
  send: ["approved"],
  ship: ["placed", "approved"],
  deliver: ["shipped"],
  hold: ["in_review", "approved", "placed"],
  cancel: ["pending_payment", "in_review", "approved", "on_hold"],
  refund: ["in_review", "approved", "on_hold", "cancelled", "placed", "shipped", "delivered"],
};

export async function staffAction(orderId: string, action: string, staff: string, data: { note?: string; tracking?: string; supplier?: string } = {}) {
  const store = getStore();
  const order = await store.getOrder(orderId);
  if (!order) throw new DesignError("Order not found.", 404, "not_found");
  if (action === "note") {
    const note = (data.note ?? "").trim();
    if (!note) return order;
    await store.updateOrder(order.id, { staff_notes: [order.staff_notes, note].filter(Boolean).join("\n") });
    await store.addOrderEvent({ order_id: order.id, kind: "note", message: note, actor: staff });
    return store.getOrder(order.id);
  }
  if (!ALLOWED[action]) throw new DesignError("Unknown action.");
  if (!ALLOWED[action].includes(order.status)) throw new DesignError(`Can't ${action} an order that is ${order.status.replace("_", " ")}.`, 409, "bad_state");

  let patch: Partial<OrderRow> = {};
  let message = "";
  switch (action) {
    case "approve":
      patch = { status: "approved" };
      message = "Design checked and approved for packing.";
      break;
    case "send": {
      const supplier = getSupplier(data.supplier);
      if (!supplier.ready()) throw new DesignError(`${supplier.label} isn't set up yet (missing keys).`, 409, "supplier_off");
      const found = await loadDesign(order.design_id, order.version);
      if (!found?.version) throw new DesignError("The design version for this order is missing.", 409, "missing");
      const r = await supplier.place(order, partsList(found.version.model));
      patch = { status: "placed", supplier: supplier.id, supplier_order_id: r.supplierOrderId, supplier_status: r.status };
      message = `Sent to ${supplier.label}: ${r.supplierOrderId}.${r.note ? " " + r.note : ""}`;
      break;
    }
    case "ship": {
      const tracking = (data.tracking ?? "").trim();
      if (tracking && !/^https?:\/\//.test(tracking)) throw new DesignError("Tracking must be a link starting with http.");
      patch = { status: "shipped", tracking_url: tracking || null, supplier_status: "shipped" };
      message = tracking ? `Shipped. Tracking: ${tracking}` : "Shipped.";
      break;
    }
    case "deliver":
      patch = { status: "delivered" };
      message = "Delivered.";
      break;
    case "hold":
      patch = { status: "on_hold" };
      message = `On hold.${data.note ? " " + data.note : ""}`;
      break;
    case "cancel":
      patch = { status: "cancelled" };
      message = `Cancelled.${data.note ? " " + data.note : ""}${order.paid_at ? " Refund the payment in the Stripe dashboard." : ""}`;
      break;
    case "refund":
      patch = { status: "refunded" };
      message = `Marked refunded.${data.note ? " " + data.note : ""} (Issue the refund itself in the Stripe dashboard.)`;
      break;
  }
  const updated = (await store.updateOrder(order.id, patch))!;
  await store.addOrderEvent({ order_id: order.id, kind: action, message, actor: staff });
  await store.audit(staff, `order.${action}`, order.id, data);
  if (action === "ship" && updated.email) {
    const m = emails.orderShipped(updated);
    await sendEmail(updated.email, m.subject, m.html);
  }
  return updated;
}

/** Ask the supplier for news on placed orders (called by cron). */
export async function syncSupplierStatus() {
  const store = getStore();
  const placed = await store.listOrders({ status: "placed", limit: 50 });
  let shipped = 0;
  for (const o of placed) {
    if (!o.supplier) continue;
    try {
      const s = await getSupplier(o.supplier).status(o);
      if (s.status === "shipped") {
        await staffAction(o.id, "ship", "supplier-sync", { tracking: s.trackingUrl ?? undefined });
        shipped++;
      } else if (s.status !== o.supplier_status) await store.updateOrder(o.id, { supplier_status: s.status });
    } catch (err) {
      console.error("[supplier sync]", o.number, err);
    }
  }
  return shipped;
}

export function canSeeOrder(o: OrderRow, actor: Actor) {
  if (actor.isAdmin) return true;
  if (actor.userId && o.user_id === actor.userId) return true;
  return !o.user_id && !!actor.guestId && o.guest_id === actor.guestId;
}
