/**
 * Checks every figure hair piece, hat and body part against the LDraw parts library (GitHub mirror):
 *   npx tsx scripts/figure-parts-check.mts   -> exits 1 if a part is missing, moved or obsolete
 */
import { execFileSync } from "node:child_process";
import { BEARD_PART, BODY_PARTS, HAIR_PIECES } from "../src/lib/figure-parts";

const MIRROR = "https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/complete/ldraw/parts";
const parts = new Map<string, string>();
for (const p of Object.values(HAIR_PIECES)) if (p.part) parts.set(p.part, p.ldraw ?? "");
for (const p of [BEARD_PART, ...Object.values(BODY_PARTS)]) parts.set(p.part, p.ldraw);
let bad = 0;
for (const [id, title] of parts) {
  let line = "";
  try {
    line = execFileSync("curl", ["-sfL", "--max-time", "30", `${MIRROR}/${id}.dat`], { encoding: "utf8" }).split("\n")[0].replace(/^0\s+/, "").trim();
  } catch {
    line = "";
  }
  const ok = line && !line.startsWith("~") && line.replace(/\s+/g, " ") === title.replace(/\s+/g, " ");
  if (!ok) bad++;
  console.log(`${ok ? "ok " : "BAD"} ${id.padEnd(7)} ${title}${ok ? "" : `  (library says: ${line || "missing"})`}`);
}
console.log(`${parts.size - bad} of ${parts.size} figure parts found in the LDraw library`);
process.exit(bad ? 1 : 0);
