/**
 * Shared logic for the public REST API (/api/v1) and the MCP server (/api/mcp).
 * Both authenticate with an API key made on the account page; actions run as that user.
 */
import { apiKeyFrom } from "./apikeys";
import { SITE_URL } from "./brand";
import { canEdit, canView, DesignError, loadDesign, presentDesign, startDesign, startEdit, type Actor } from "./designs";
import { partsList } from "./engine/build";
import type { Tier } from "./engine/blueprint";
import { FORMATS } from "./files";
import { planLife } from "./life/plan";
import { canSeeOrder, createCheckout } from "./orders";
import { KIT_PRICES, lifeAddOnCents, quote, SHIP_COUNTRIES } from "./pricing";
import { getStore, type OrderRow } from "./store";

export async function apiActor(req: Request, endpoint: string): Promise<Actor> {
  const key = await apiKeyFrom(req, endpoint);
  if (!key) throw new DesignError("Add an API key: Authorization: Bearer wb_... (make one on your account page).", 401, "unauthorized");
  return { userId: key.user_id, guestId: null };
}

const fileLinks = (id: string, version: number) =>
  Object.fromEntries(Object.keys(FORMATS).map((f) => [f, `${SITE_URL}/api/v1/designs/${id}/files/${f}?v=${version}`]));

export async function apiCreateDesign(actor: Actor, input: { prompt?: unknown; tier?: unknown; quality?: unknown }, source: "api" | "mcp") {
  const d = await startDesign(
    { prompt: String(input.prompt ?? ""), tier: input.tier as Tier | undefined, quality: input.quality === "premium" ? "premium" : "standard", source },
    actor,
  );
  return { id: d.id, status: d.status, url: `${SITE_URL}/d/${d.id}` };
}

export async function apiGetDesign(actor: Actor, id: string, opts: { version?: number; withModel?: boolean } = {}) {
  const found = await loadDesign(id, opts.version);
  if (!found || !canView(found.design, actor)) throw new DesignError("Design not found.", 404, "not_found");
  const out = presentDesign(found.design, found.version, { withModel: opts.withModel });
  return { ...out, url: `${SITE_URL}/d/${id}`, files: found.version ? fileLinks(id, found.version.version) : null };
}

export async function apiEditDesign(actor: Actor, id: string, instruction: unknown) {
  const d = await getStore().getDesign(id);
  if (!d || !canEdit(d, actor)) throw new DesignError("Design not found.", 404, "not_found");
  await startEdit(d, String(instruction ?? ""), actor);
  return { id, status: "queued", nextVersion: d.current_version + 1 };
}

export async function apiParts(actor: Actor, id: string, version?: number) {
  const found = await loadDesign(id, version);
  if (!found || !canView(found.design, actor)) throw new DesignError("Design not found.", 404, "not_found");
  if (!found.version) throw new DesignError("The design isn't ready yet.", 409, "not_ready");
  const parts = partsList(found.version.model);
  return { id, version: found.version.version, pieceCount: found.version.piece_count, parts };
}

/** Bring to life: the electronics, wiring and game for a design. */
export async function apiLife(actor: Actor, id: string, version?: number) {
  const found = await loadDesign(id, version);
  if (!found || !canView(found.design, actor)) throw new DesignError("Design not found.", 404, "not_found");
  if (!found.version) throw new DesignError("The design isn't ready yet.", 409, "not_ready");
  const plan = planLife(found.version.model, found.design.prompt);
  return { id, designVersion: found.version.version, ...plan, addOnCents: lifeAddOnCents(plan.electronicsUsd), howToOrder: "Call order_kit with alive: true to add these electronics, tested and loaded with this set's code.", firmware: `${SITE_URL}/api/v1/designs/${id}/files/waku?v=${found.version.version}` };
}

export async function apiQuote(actor: Actor, input: { designId?: unknown; pieces?: unknown; country?: unknown; alive?: unknown }) {
  const country = String(input.country ?? "US").toUpperCase();
  if (!SHIP_COUNTRIES.includes(country)) throw new DesignError(`We ship to: ${SHIP_COUNTRIES.join(", ")}.`, 422, "country");
  let pieces = Number(input.pieces);
  let lifeCents = 0;
  if (input.designId) {
    const found = await loadDesign(String(input.designId));
    if (!found || !canView(found.design, actor)) throw new DesignError("Design not found.", 404, "not_found");
    if (!found.version) throw new DesignError("The design isn't ready yet.", 409, "not_ready");
    pieces = found.version.piece_count;
    if (input.alive === true || input.alive === "true") lifeCents = lifeAddOnCents(planLife(found.version.model, found.design.prompt).electronicsUsd);
  }
  if (!Number.isFinite(pieces) || pieces <= 0) throw new DesignError("Give designId or pieces.");
  const q = quote(pieces, country, lifeCents);
  if (!q) throw new DesignError(`Our largest kit holds ${KIT_PRICES.large.maxPieces} pieces.`, 422, "too_big");
  return { pieces, country, ...q, kit: KIT_PRICES[q.tier].label };
}

const presentOrder = (o: OrderRow) => ({
  id: o.id,
  number: o.number,
  status: o.status,
  designId: o.design_id,
  version: o.version,
  title: o.title,
  pieces: o.piece_count,
  alive: (o.life_cents ?? 0) > 0,
  lifeCents: o.life_cents ?? 0,
  totalCents: o.total_cents,
  currency: o.currency,
  country: o.country,
  trackingUrl: o.tracking_url,
  paidAt: o.paid_at,
  createdAt: o.created_at,
  url: `${SITE_URL}/orders/${o.id}`,
});

/** Starts checkout. The API never takes payment itself: a person opens checkoutUrl and pays. */
export async function apiOrder(actor: Actor, input: { designId?: unknown; version?: unknown; country?: unknown; email?: unknown; alive?: unknown }) {
  const { order, url } = await createCheckout(
    { designId: String(input.designId ?? ""), version: Number(input.version) || undefined, country: input.country ? String(input.country) : undefined, email: input.email ? String(input.email) : null, alive: input.alive === true || input.alive === "true" },
    actor,
  );
  return { ...presentOrder(order), checkoutUrl: url.startsWith("http") ? url : `${SITE_URL}${url}`, note: "A person must open checkoutUrl and pay. Kits are checked by staff before they ship." };
}

export async function apiOrderStatus(actor: Actor, id: string) {
  const store = getStore();
  const o = (await store.getOrder(id)) ?? (await store.getOrderByNumber(id));
  if (!o || !canSeeOrder(o, actor)) throw new DesignError("Order not found.", 404, "not_found");
  return presentOrder(o);
}
