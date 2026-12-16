/**
 * Checks the free designer on every subject in the library at every size: the right builder is
 * picked, the build connects, nothing is trimmed and it stays in budget. Writes renders when given a folder.
 * npx tsx scripts/subjects-check.mts [out-folder] [only-key]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { SUBJECTS, findSubject } from "../src/lib/engine/subjects";
import { templateBlueprint } from "../src/lib/engine/templates";
import { buildModel } from "../src/lib/engine/build";
import { BlueprintSchema, TIERS, type Tier } from "../src/lib/engine/blueprint";
import { renderImage } from "../src/lib/engine/raster";
import { encodePng } from "../src/lib/engine/png";

const [out, only] = process.argv.slice(2);
if (out) mkdirSync(out, { recursive: true });
let bad = 0;
for (const s of SUBJECTS) {
  if (only && s.key !== only) continue;
  const prompt = `a ${s.words[0].trim()}`;
  const found = findSubject(prompt);
  if (found?.key !== s.key) {
    console.log(`MISMATCH ${prompt} -> ${found?.key}`);
    bad++;
  }
  for (const tier of ["small", "medium", "large"] as Tier[]) {
    const bp = templateBlueprint(prompt, tier);
    const ok = BlueprintSchema.safeParse(bp);
    if (!ok.success) {
      console.log(`SCHEMA ${s.key} ${tier}: ${ok.error.issues[0].path.join(".")} ${ok.error.issues[0].message}`);
      bad++;
      continue;
    }
    const m = buildModel(bp, tier);
    const r = m.report;
    const problems = [
      m.pieceCount < 12 && "tiny",
      r.components > 1 && `${r.components} parts`,
      r.trimmed > Math.max(2, m.pieceCount * 0.03) && `trimmed ${r.trimmed}`,
      (r.weakJoints ?? 0) > Math.max(4, m.pieceCount * 0.03) && `weak ${r.weakJoints}`,
      r.onSlopes > 0 && `onSlopes ${r.onSlopes}`,
      m.overBudget && `over ${m.pieceCount}/${TIERS[tier].maxPieces}`,
    ].filter(Boolean);
    if (problems.length) bad++;
    const minor = r.trimmed > 0 && !problems.length ? ` (${r.trimmed} small detail${r.trimmed > 1 ? "s" : ""} left out)` : "";
    console.log(`${s.key.padEnd(16)} ${tier.padEnd(6)} ${String(m.pieceCount).padStart(4)} pcs  ${problems.join(", ") || "ok"}${minor}  ${bp.title}`);
    if (out && (tier === "medium" || only)) writeFileSync(`${out}/${s.key.replace(/ /g, "-")}-${tier}.png`, encodePng(renderImage(m, { width: 360, height: 300, yaw: -30, ss: 1, background: [255, 255, 255, 255] })));
  }
}
console.log(bad ? `${bad} problems` : "all subjects ok");
process.exitCode = bad ? 1 : 0;
