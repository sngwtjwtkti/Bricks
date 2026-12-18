import { getViewer } from "@/lib/auth";
import { canView, loadDesign } from "@/lib/designs";
import { buildModel } from "@/lib/engine/build";
import { templateBlueprint } from "@/lib/engine/templates";
import { errorResponse, json } from "@/lib/http";
import { planLife } from "@/lib/life/plan";
import { lifeAddOnCents } from "@/lib/pricing";
import { setBySlug } from "@/lib/shop";

type AliveQuote = { cents: number | null; parts: number; summary: string };

// Shop sets are built the same way every time, so their price is worked out once per server.
const setCache = new Map<string, AliveQuote>();

function priceOf(model: Parameters<typeof planLife>[0], prompt: string): AliveQuote {
  const plan = planLife(model, prompt);
  // the same rule as checkout (orders.ts): a Heart alone is nothing to bring to life
  const alive = plan.nodes.length >= 2;
  return { cents: alive ? lifeAddOnCents(plan.electronicsUsd) : null, parts: Math.max(0, plan.nodes.length - 1), summary: plan.summary };
}

/**
 * The "Make it alive" price for a bag line, before checkout: ?set=<slug> or ?design=<id>.
 * Free to call: it runs the planner on the server, no AI. cents is null when nothing in it can come alive.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const slug = url.searchParams.get("set");
    const id = url.searchParams.get("design");
    if (slug) {
      const s = setBySlug(slug.slice(0, 60));
      if (!s) return json({ error: { code: "not_found", message: "That set isn't in the shop." } }, 404);
      let q = setCache.get(s.slug);
      if (!q) {
        q = priceOf(buildModel(templateBlueprint(s.prompt, s.tier), s.tier), s.prompt);
        setCache.set(s.slug, q);
      }
      return json(q, 200, { "cache-control": "public, max-age=300" });
    }
    if (id) {
      const found = await loadDesign(id.slice(0, 60));
      if (!found || !found.version || !canView(found.design, await getViewer())) return json({ error: { code: "not_found", message: "That design isn't here." } }, 404);
      return json(priceOf(found.version.model, found.design.prompt ?? found.design.title));
    }
    return json({ error: { code: "invalid", message: "Say which set or design." } }, 422);
  } catch (err) {
    return errorResponse(err);
  }
}
