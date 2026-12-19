/**
 * The "Make it alive" add-on with the Wishbrick Core board: cost per stage for a few real plans.
 *   npx tsx hardware/core-board/gen/alive-cost.mts
 * Free: plans with the rules planner only (no AI calls).
 */
import gallery from "../../../src/lib/gallery.json" with { type: "json" };
import { buildModel } from "../../../src/lib/engine/build";
import { sceneBlueprint } from "../../../src/lib/engine/scene-templates";
import { templateBlueprint } from "../../../src/lib/engine/templates";
import { planLife } from "../../../src/lib/life/plan";
import { compareLife } from "../../../src/lib/production/costdown";
import { lifeAddOnCents } from "../../../src/lib/pricing";

const pick = ["wizards-keep", "lionguard-castle", "treasure-cove"];
for (const g of (gallery as { slug: string; prompt: string; tier: string }[]).filter((x) => pick.includes(x.slug))) {
  const bp = sceneBlueprint(g.prompt, "large") ?? templateBlueprint(g.prompt, "large");
  const plan = planLife(buildModel(bp, "large"), g.prompt);
  const c = compareLife(plan);
  console.log(`\n${g.slug}: ${plan.nodes.length} boards, shop-price electronics $${plan.electronicsUsd}`);
  console.log(`  price today (rule x1.5 + $19): $${(lifeAddOnCents(plan.electronicsUsd) / 100).toFixed(2)}`);
  for (const s of c.stages) console.log(`  cost at ${s.stage.padEnd(7)}: $${s.totalUsd.toFixed(2)} (parts $${s.partsUsd.toFixed(2)})`);
  console.log(`  proposed price at carrier/100 a month: $${(c.carrierCents / 100).toFixed(2)}, at core/1,000 a month: $${(c.coreCents / 100).toFixed(2)}; margins ${c.margins.map((m) => "$" + m.toFixed(2)).join(" / ")}`);
}
