/**
 * Checks that every hair piece, hat and body part the figure page uses is in the shared parts
 * library (src/lib/engine/library.ts, itself checked against LDraw by scripts/build-library.mts):
 *   npx tsx scripts/figure-parts-check.mts   -> exits 1 if one is missing
 */
import { LIBRARY_BY_ID } from "../src/lib/engine/library";
import { BEARD_PART, BODY_PARTS, HAIR_PIECES, HELD_ITEMS } from "../src/lib/figure-parts";
import { geoFile } from "../src/lib/engine/partgeo";

const ids = new Set<string>();
for (const p of Object.values(HAIR_PIECES)) if (p.part) ids.add(p.part);
for (const p of [BEARD_PART, ...Object.values(BODY_PARTS)]) ids.add(p.part);
// held items, the shield and the cape, which the 3D view also draws from their real shapes
for (const p of Object.values(HELD_ITEMS)) ids.add(p.part);
ids.add("3846");
ids.add("4524");
const missing = [...ids].filter((id) => !LIBRARY_BY_ID[id] || !geoFile(id));
for (const id of missing) console.log(`missing from the parts library: ${id} (add it to scripts/library-candidates.txt and run build-library)`);
console.log(`${ids.size - missing.length} of ${ids.size} figure parts are in the parts library`);
process.exit(missing.length ? 1 : 0);
