import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { DesignError, startCatalogSet, startFigure } from "@/lib/designs";
import { errorResponse, json, readJson } from "@/lib/http";
import { BAG_MAX_ITEMS, createBagCheckout } from "@/lib/orders";
import { characterById, setBySlug } from "@/lib/shop";

const Line = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("set"), slug: z.string().max(60), qty: z.number().int().min(1).max(5), alive: z.boolean().optional() }),
  z.object({ kind: z.literal("character"), id: z.string().max(60), qty: z.number().int().min(1).max(5) }),
  z.object({ kind: z.literal("figure"), spec: z.unknown(), qty: z.number().int().min(1).max(5) }),
  z.object({ kind: z.literal("design"), id: z.string().max(60), qty: z.number().int().min(1).max(5), alive: z.boolean().optional() }),
]);
const Body = z.object({ lines: z.array(Line).min(1).max(10), country: z.string().max(2).optional(), email: z.string().email().max(200).optional().or(z.literal("")) });

/**
 * Checks out the bag. Prices come from the server's own catalog, never from the browser. Each set or
 * character becomes a ready design (no AI call), then every kit or figure becomes one order in a
 * single payment. Sets and designs can be ordered alive (with the electronics add-on, priced on the server).
 */
export async function POST(req: Request) {
  try {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw new DesignError("Something in the bag didn't look right. Remove it and add it again.", 422, "invalid");
    const { lines, country, email } = parsed.data;
    if (lines.reduce((n, l) => n + l.qty, 0) > BAG_MAX_ITEMS) throw new DesignError(`One checkout takes up to ${BAG_MAX_ITEMS} items.`, 422, "too_many");
    const viewer = await getViewer();
    const ids: { designId: string; alive: boolean }[] = [];
    for (const l of lines) {
      let id: string;
      if (l.kind === "set") {
        if (!setBySlug(l.slug)) throw new DesignError("A set in your bag isn't in the shop any more.", 422, "gone");
        id = (await startCatalogSet(l.slug, viewer)).id;
      } else if (l.kind === "character") {
        const c = characterById(l.id);
        if (!c) throw new DesignError("A character in your bag isn't in the shop any more.", 422, "gone");
        id = (await startFigure(c.spec, viewer, { catalog: true })).id;
      } else if (l.kind === "figure") {
        id = (await startFigure(l.spec, viewer)).id;
      } else id = l.id;
      const alive = (l.kind === "set" || l.kind === "design") && !!l.alive;
      for (let i = 0; i < l.qty; i++) ids.push({ designId: id, alive });
    }
    const { orders, url } = await createBagCheckout(ids, { country, email: email || null }, viewer);
    return json({ orderIds: orders.map((o) => o.id), url });
  } catch (err) {
    return errorResponse(err);
  }
}
