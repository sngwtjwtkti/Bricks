/** Renders the landing-page gallery: npx tsx scripts/gallery.mts -> public/gallery/*.png + src/lib/gallery.json */
import { mkdirSync, writeFileSync } from "node:fs";
import { templateBlueprint } from "../src/lib/engine/templates";
import { buildModel } from "../src/lib/engine/build";
import { renderImage } from "../src/lib/engine/raster";
import { encodePng } from "../src/lib/engine/png";
import { loadModelGeos } from "../src/lib/engine/partgeo-node";
import { KNIGHTS_CASTLE_PROMPT, MAGIC_HOUSE_PROMPT, PIRATE_COVE_PROMPT } from "../src/lib/engine/showcase";
import type { Tier } from "../src/lib/engine/blueprint";

const ITEMS: { slug: string; prompt: string; tier: Tier; yaw?: number }[] = [
  { slug: "stadium", prompt: "Create a soccer stadium", tier: "large" },
  { slug: "wizards-keep", prompt: MAGIC_HOUSE_PROMPT, tier: "large" },
  { slug: "farm", prompt: "A farm with a red barn, a tractor and cows", tier: "large" },
  { slug: "rocket-launch", prompt: "A space rocket launch with astronauts", tier: "large" },
  { slug: "fire-station", prompt: "A fire station with a fire truck", tier: "medium" },
  { slug: "treasure-cove", prompt: PIRATE_COVE_PROMPT, tier: "large" },
  { slug: "city-street", prompt: "A city street with a red bus and a taxi", tier: "large" },
  { slug: "castle", prompt: KNIGHTS_CASTLE_PROMPT, tier: "large" },
  { slug: "lighthouse", prompt: "A red and white lighthouse on an island", tier: "large" },
  { slug: "iron-tower", prompt: "The Eiffel Tower", tier: "large" },
  { slug: "birthday-cake", prompt: "A pink birthday cake with candles", tier: "medium" },
  { slug: "pagoda", prompt: "A red pagoda with green roofs", tier: "large" },
];
mkdirSync("public/gallery", { recursive: true });
const out = ITEMS.map((it) => {
  const m = buildModel(templateBlueprint(it.prompt, it.tier), it.tier);
  if (!process.env.NO_GEO) loadModelGeos(m);
const img = renderImage(m, { width: 720, height: 540, yaw: it.yaw ?? -30, ss: 2, background: [255, 255, 255, 255] });
  writeFileSync(`public/gallery/${it.slug}.png`, encodePng(img));
  console.log(it.slug, m.pieceCount, m.report.ok);
  return { slug: it.slug, prompt: it.prompt, tier: it.tier, title: m.title, pieces: m.pieceCount };
});
writeFileSync("src/lib/gallery.json", JSON.stringify(out, null, 2) + "\n");
