/**
 * Cost-down plan for the "make it alive" add-on.
 *
 * Today's price (src/lib/pricing.ts) is shop price x1.5 + $19, which put $401.99 on the $89 Wizards'
 * Keep. Two thirds of that bill is the same five things on every part: the board, its power bank,
 * the breadboard, jumper wires and a USB cable. The plan removes them in two steps (see sources.ts).
 *
 * PROPOSAL ONLY: `proposedLifeAddOnCents` is not used by checkout. Switching it on is one line in
 * src/lib/pricing.ts once Dave says yes and the parts for that stage are on the shelf.
 */
import type { LifePlan } from "../life/plan";
import { lifeAddOnCents } from "../pricing";
import { MODULE_COSTS } from "./sources";

export type CostStage = "v0" | "carrier" | "core";

/** Per kit: anti-static pouch, labels, quick-start card with the controller QR code (estimate). */
export const KIT_EXTRAS_USD: Record<CostStage, number> = { v0: 1.5, carrier: 1, core: 0.6 };
/** Bench time per part to flash and test (minutes) and the hourly cost used (estimate, Israel). */
export const BENCH_MIN_PER_NODE: Record<CostStage, number> = { v0: 10, carrier: 4, core: 1.5 };
export const BENCH_USD_PER_HOUR = 15;

export interface StageCost {
  stage: CostStage;
  partsUsd: number;
  extrasUsd: number;
  benchUsd: number;
  totalUsd: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function costAt(plan: Pick<LifePlan, "bom" | "nodes">, stage: CostStage): StageCost {
  const partsUsd = plan.bom.reduce((s, l) => s + (MODULE_COSTS[l.id]?.[stage] ?? l.each) * l.qty, 0);
  const extrasUsd = KIT_EXTRAS_USD[stage];
  const benchUsd = (plan.nodes.length * BENCH_MIN_PER_NODE[stage] * BENCH_USD_PER_HOUR) / 60;
  return { stage, partsUsd: r2(partsUsd), extrasUsd, benchUsd: r2(benchUsd), totalUsd: r2(partsUsd + extrasUsd + benchUsd) };
}

/**
 * Proposed price: the cost at the stage we actually buy at, x1.8 + $9, rounded up to the next $10
 * minus a cent. x1.8 leaves room for card fees, warranty swaps (electronics come back more than
 * bricks) and ads. Dropping the price before the parts are cheaper would sell at a loss (see the
 * "now" margins on /admin/ops/plan), so the price steps down with the buying stage:
 *  - now (shop parts): keep today's rule;
 *  - carrier board in stock (~100 kits/month): carrier price;
 *  - Core board in stock (~1,000 kits/month): core price.
 */
export const PROPOSED_MULTIPLIER = 1.8;
export const PROPOSED_BASE_USD = 9;
export const PROPOSED_FLOOR_CENTS = 2999;

export function proposedLifeAddOnCents(plan: Pick<LifePlan, "bom" | "nodes">, stage: Exclude<CostStage, "v0"> = "core") {
  if (!plan.bom.length) return 0;
  const target = costAt(plan, stage).totalUsd * PROPOSED_MULTIPLIER + PROPOSED_BASE_USD;
  return Math.max(PROPOSED_FLOOR_CENTS, Math.ceil(target / 10) * 1000 - 1);
}

export function compareLife(plan: Pick<LifePlan, "bom" | "nodes" | "electronicsUsd">) {
  const current = lifeAddOnCents(plan.electronicsUsd);
  const atCarrier = proposedLifeAddOnCents(plan, "carrier");
  const atCore = proposedLifeAddOnCents(plan, "core");
  const stages = (["v0", "carrier", "core"] as CostStage[]).map((s) => costAt(plan, s));
  const margin = (priceCents: number, s: StageCost) => r2(priceCents / 100 - s.totalUsd - (priceCents / 100) * 0.04); // ~4% card fees
  return {
    currentCents: current,
    carrierCents: atCarrier,
    coreCents: atCore,
    stages,
    /** Margin of the price that goes with each stage: today's rule now, carrier price, core price. */
    margins: [margin(current, stages[0]), margin(atCarrier, stages[1]), margin(atCore, stages[2])],
  };
}

/** Where the money goes on a plan today: the share of the bill that is per-part overhead. */
export function overheadShare(plan: Pick<LifePlan, "bom">) {
  const overhead = new Set(["board", "power_bank", "breadboard", "jumpers", "usb_cable"]);
  const all = plan.bom.reduce((s, l) => s + l.total, 0);
  const oh = plan.bom.filter((l) => overhead.has(l.id)).reduce((s, l) => s + l.total, 0);
  return all ? oh / all : 0;
}
