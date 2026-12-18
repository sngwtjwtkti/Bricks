/**
 * Which kit a /play/<kit> address means, and its game file and parts.
 *   kickoff, santa       the hand-built WAKU sets (games.ts)
 *   d-<design id>        a design on the site, planned by "Bring to life" (life/plan.ts)
 *   o-<order id>         an order: the plan frozen on it when it was bought
 * Server only (reads the store).
 */
import { canView, loadDesign } from "../designs";
import { canSeeOrder } from "../orders";
import { getStore } from "../store";
import { planLife, type LifePlan } from "../life/plan";
import type { Viewer } from "../auth";
import { BUILT_IN_KITS } from "./games";
import type { SimNode } from "./engine";
import type { PlayGame } from "./protocol";

export interface PlayKit {
  id: string;
  title: string;
  blurb: string;
  game: PlayGame;
  nodes: SimNode[];
  orderNumber?: string;
  designId?: string;
  /** The set was bought with "Make it alive", so a real Heart may exist. */
  hasRealSet: boolean;
}

function fromPlan(id: string, plan: LifePlan, extra: Partial<PlayKit>): PlayKit {
  return {
    id,
    title: plan.title || "Your set",
    blurb: plan.summary,
    game: plan.game as PlayGame,
    nodes: plan.nodes.map((n) => ({ id: n.id, label: n.label, ports: n.ports.map((p) => ({ name: p.name, kind: p.kind, does: p.does })) })),
    hasRealSet: false,
    ...extra,
  };
}

export async function resolveKit(kit: string, viewer: Viewer): Promise<PlayKit | null> {
  const built = BUILT_IN_KITS.find((k) => k.id === kit);
  if (built) return { id: built.id, title: built.title, blurb: built.blurb, game: built.game, nodes: built.nodes, hasRealSet: false };
  if (kit.startsWith("d-")) {
    const found = await loadDesign(kit.slice(2)).catch(() => null);
    if (!found?.version?.model || !canView(found.design, viewer)) return null;
    return fromPlan(kit, planLife(found.version.model, found.design.prompt ?? found.design.title), { designId: found.design.id, title: found.design.title });
  }
  if (kit.startsWith("o-")) {
    const order = await getStore().getOrder(kit.slice(2)).catch(() => null);
    if (!order || !canSeeOrder(order, viewer)) return null;
    let plan = (order.life_plan as LifePlan | null) ?? null;
    if (!plan) {
      const v = await getStore().getVersion(order.design_id, order.version).catch(() => null);
      if (!v?.model) return null;
      plan = planLife(v.model, order.title);
    }
    return fromPlan(kit, plan, { title: order.title, orderNumber: order.number, designId: order.design_id, hasRealSet: (order.life_cents ?? 0) > 0 });
  }
  return null;
}
