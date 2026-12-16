/** Dev helper: npx tsx scripts/render-bp.mts blueprint.json tier out.png [yaw] -> renders a saved blueprint (e.g. one Claude made). */
import { readFileSync, writeFileSync } from "node:fs";
import { buildModel } from "../src/lib/engine/build";
import { renderImage } from "../src/lib/engine/raster";
import { encodePng } from "../src/lib/engine/png";
import { loadModelGeos } from "../src/lib/engine/partgeo-node";
import { BlueprintSchema, type Tier } from "../src/lib/engine/blueprint";

const [file, tier = "medium", out = "/tmp/render.png", yaw = "-30"] = process.argv.slice(2);
const bp = BlueprintSchema.parse(JSON.parse(readFileSync(file, "utf8")));
const m = buildModel(bp, tier as Tier);
if (!process.env.NO_GEO) loadModelGeos(m);
const img = renderImage(m, { width: Number(process.env.W ?? 900), height: Number(process.env.H ?? 700), yaw: Number(yaw), ss: 2, background: "studio" });
writeFileSync(out, encodePng(img));
console.log(JSON.stringify({ title: bp.title, pieces: m.pieceCount, report: m.report }));
