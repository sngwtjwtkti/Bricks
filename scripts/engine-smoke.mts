import { writeFileSync, mkdirSync } from "node:fs";
import { templateBlueprint, SAMPLES } from "../src/lib/engine/templates";
import { buildModel, partsList } from "../src/lib/engine/build";
import { renderModel, drawingToSvg } from "../src/lib/engine/render";
import { makeBooklet } from "../src/lib/engine/booklet";
import { toLdr } from "../src/lib/engine/export";
import { BlueprintSchema } from "../src/lib/engine/blueprint";

const out = process.argv[2] ?? "/tmp/engine-out";
mkdirSync(out, { recursive: true });
const prompts = [
  ...SAMPLES.map((s) => [s.prompt, s.tier] as const),
  ["a blue fire truck", "medium"], ["a white rocket with red fins", "medium"], ["a green pine tree", "small"],
  ["a yellow boat", "medium"], ["a gray castle", "large"], ["a robot", "small"], ["a brown dog", "medium"],
  ["a white airplane", "medium"], ["a snowman", "small"], ["a red mushroom", "small"], ["a pink heart", "small"],
  ["a mysterious thing", "small"], ["a tan house with a dark red roof", "large"],
] as const;
for (const [p, tier] of prompts) {
  const t0 = Date.now();
  const bp = templateBlueprint(p, tier);
  BlueprintSchema.parse(bp);
  const m = buildModel(bp, tier);
  const t1 = Date.now();
  const slug = p.replace(/[^a-z]+/gi, "-").toLowerCase().slice(0, 30);
  writeFileSync(`${out}/${slug}.svg`, drawingToSvg(renderModel(m.elements, { baseplate: m.baseplate }), { background: "#fff" }));
  writeFileSync(`${out}/${slug}.ldr`, toLdr(m));
  const pdf = await makeBooklet(m, { prompt: p, brand: "Wishbrick" });
  writeFileSync(`${out}/${slug}.pdf`, pdf);
  console.log(slug.padEnd(32), tier.padEnd(7), "pieces", String(m.pieceCount).padStart(4), "types", partsList(m).length, "steps", m.steps.length, JSON.stringify(m.report), "over", m.overBudget, `${t1 - t0}ms build, pdf ${Math.round(pdf.length / 1024)}KB ${Date.now() - t1}ms`);
}
