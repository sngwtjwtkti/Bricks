/**
 * Checks that every hair piece, hat and body part the figure page uses is in the shared parts
 * library (src/lib/engine/library.ts, itself checked against LDraw by scripts/build-library.mts):
 *   npx tsx scripts/figure-parts-check.mts   -> exits 1 if one is missing
 */
import { LIBRARY_BY_ID } from "../src/lib/engine/library";
import { BEARD_PART, BODY_PARTS, HAIR_PIECES } from "../src/lib/figure-parts";

const ids = new Set<string>();
for (const p of Object.values(HAIR_PIECES)) if (p.part) ids.add(p.part);
for (const p of [BEARD_PART, ...Object.values(BODY_PARTS)]) ids.add(p.part);
const missing = [...ids].filter((id) => !LIBRARY_BY_ID[id]);
for (const id of missing) console.log(`missing from the parts library: ${id} (add it to scripts/library-candidates.txt and run build-library)`);
console.log(`${ids.size - missing.length} of ${ids.size} figure parts are in the parts library`);
process.exit(missing.length ? 1 : 0);
