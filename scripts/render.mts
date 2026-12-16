/** Dev helper: npx tsx scripts/render.mts "prompt" [tier] [out.png] [yaw] -> renders the free engine's design to a PNG. */
import { writeFileSync } from "node:fs";
import { templateBlueprint } from "../src/lib/engine/templates";
import { buildModel, partsList } from "../src/lib/engine/build";
import { renderImage } from "../src/lib/engine/raster";
import { encodePng } from "../src/lib/engine/png";
import { loadModelGeos } from "../src/lib/engine/partgeo-node";
import type { Tier } from "../src/lib/engine/blueprint";

const [prompt = "A soccer stadium", tier = "large", out = "/tmp/render.png", yaw = "-30"] = process.argv.slice(2);
const t0 = Date.now();
const bp = templateBlueprint(prompt, tier as Tier);
const m = buildModel(bp, tier as Tier);
const ms = Date.now() - t0;
if (!process.env.NO_GEO) loadModelGeos(m);
const img = renderImage(m, { width: Number(process.env.W ?? 900), height: Number(process.env.H ?? 700), yaw: Number(yaw), ss: 2, background: "studio" });
writeFileSync(out, encodePng(img));
console.log(JSON.stringify({ title: bp.title, pieces: m.pieceCount, ms, report: m.report, overBudget: m.overBudget, kinds: partsList(m).length, notes: (bp as { summary: string }).summary }));
