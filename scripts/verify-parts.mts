/**
 * Checks every part and colour the engine can place against the LDraw parts library:
 *   npx tsx scripts/verify-parts.mts            -> writes docs/parts-check.json, exits 1 on a problem
 * It designs a wide set of prompts at every size, adds every minifigure hat and held item, collects
 * all part ids, and looks each one up (through ldrawFile) in the LDraw library:
 *   - missing file            -> error
 *   - "~Moved to ..." header  -> error (the engine should use the new id)
 *   - obsolete (~ title)      -> error unless listed in LDRAW_OBSOLETE_OK
 * Colours: every LDraw colour code in the catalog must exist in LDConfig.ldr with the same RGB.
 * Source: the LDraw library mirror on GitHub (gkjohnson/ldraw-parts-library), because ldraw.org
 * blocks automated downloads. Files are cached in $LDRAW_CACHE (default /tmp/ldparts).
 * Not checked here: whether each part is sold in each colour (needs BrickLink or Rebrickable data).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { templateBlueprint } from "../src/lib/engine/templates";
import { buildModel, partsList } from "../src/lib/engine/build";
import { TIER_NAMES } from "../src/lib/engine/blueprint";
import { COLORS } from "../src/lib/engine/catalog";
import { extraParts, HATS, HEAD_PARTS, HOLDS, PLACEABLE_PARTS, PLATE_SIZES, type Extra } from "../src/lib/engine/extras";
import { MONSTER_DEFAULTS, MONSTER_KINDS } from "../src/lib/engine/creature";
import { ldrawFile, LDRAW_OBSOLETE_OK } from "../src/lib/engine/parts";

const MIRROR = "https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/complete/ldraw";
const CACHE = process.env.LDRAW_CACHE || "/tmp/ldparts";
mkdirSync(CACHE, { recursive: true });

function get(rel: string): string | null {
  const local = join(CACHE, rel.replace(/\//g, "__"));
  if (existsSync(local)) {
    const t = readFileSync(local, "utf8");
    return t === "404" ? null : t;
  }
  try {
    const t = execFileSync("curl", ["-sfL", "--max-time", "30", `${MIRROR}/${rel}`], { encoding: "utf8" });
    writeFileSync(local, t);
    return t;
  } catch {
    writeFileSync(local, "404");
    return null;
  }
}

const PROMPTS = [
  "Create a soccer stadium", "A basketball arena", "A farm with a tractor and cows", "A city street with a red bus",
  "A space rocket launch", "A fire station with a fire truck", "A police station", "A race track", "An airport with a jet",
  "A zoo with a dinosaur and elephants", "A red sports car", "A dog", "A cat", "A horse", "A giraffe", "A helicopter",
  "A school bus", "A garbage truck", "An ice cream van", "A taxi", "A jeep", "An ambulance", "A tractor", "A pig",
  "A big yellow rubber duck", "A little white cottage with a red roof and a pine tree", "A castle", "A robot", "A snowman",
  "A wizard's house with a dragon and an army of wizards", "A pirate ship on a treasure island", "A knights' castle with a hero",
  "A mushroom", "A heart", "A tree", "Something nobody has a template for",
  "Create a prince saves the princess from a very ugly monster", "A troll attacks a village", "A robot and a knight", "A red and white lighthouse on an island",
  "A little white cottage with a red roof and a pine tree",
];

const used = new Map<string, { name: string; colors: Set<string> }>();
const add = (part: string, name: string, color: string) => {
  const cur = used.get(part) ?? { name, colors: new Set<string>() };
  cur.colors.add(color);
  used.set(part, cur);
};
for (const p of PROMPTS)
  for (const tier of TIER_NAMES) {
    const m = buildModel(templateBlueprint(p, tier), tier);
    for (const l of partsList(m)) add(l.part, l.name, l.color);
  }
for (const hat of HATS)
  for (const hold of HOLDS) {
    const e: Extra = { t: "minifig", x: 0, y: 0, z: 0, r: 0, fig: { torso: "red", legs: "blue", hat, hold, cape: "red", beard: "white", magic: "trans light blue" } } as Extra;
    for (const p of extraParts(e)) add(p.part, p.name, p.color);
  }

// every creature kind, every plate size and the landscaping parts
for (const kind of MONSTER_KINDS)
  for (const p of extraParts({ t: "monster", x: 0, y: 0, z: 0, r: 0, monster: { kind, ...MONSTER_DEFAULTS[kind] } } as Extra)) add(p.part, p.name, p.color);
for (const [w, l] of PLATE_SIZES) for (const p of extraParts({ t: "plate", x: 0, y: 0, z: 0, r: 0, n: w * 100 + l, c: "green" } as Extra)) add(p.part, p.name, p.color);
// every hair piece and hat a figure may wear, and every library part a designer may place
for (const h of HEAD_PARTS) for (const p of extraParts({ t: "minifig", x: 0, y: 0, z: 0, r: 0, fig: { torso: "red", legs: "blue", hair: h.id } } as Extra)) add(p.part, p.name, p.color);
for (const lp of PLACEABLE_PARTS) for (const p of extraParts({ t: "part", p: lp.id, x: 0, y: 0, z: 0, r: 0 } as Extra)) add(p.part, p.name, p.color);
for (const t of ["grass", "round plate", "cheese", "round tree", "rock"] as const) for (const p of extraParts({ t, x: 0, y: 0, z: 0, r: 0 } as Extra)) add(p.part, p.name, p.color);

const parts = [...used.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([part, u]) => {
  const file = ldrawFile(part);
  const text = get(`parts/${file}.dat`);
  const title = text?.split("\n")[0].replace(/^0\s+/, "").trim() ?? "";
  let status = "ok";
  if (!text) status = "missing";
  else if (/^~Moved to/i.test(title)) status = "moved";
  else if (title.startsWith("~") && !LDRAW_OBSOLETE_OK.has(part)) status = "obsolete";
  return { part, ldraw: `${file}.dat`, engineName: u.name, ldrawTitle: title, colors: [...u.colors].sort(), status };
});

const cfg = get("LDConfig.ldr") ?? "";
const codes = new Map<number, string>();
for (const line of cfg.split("\n")) {
  const m = line.match(/!COLOUR\s+(\S+)\s+CODE\s+(\d+)\s+VALUE\s+#([0-9A-Fa-f]{6})/);
  if (m) codes.set(Number(m[2]), `${m[1]} #${m[3].toUpperCase()}`);
}
const hex = (rgb: readonly number[]) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
const colors = Object.entries(COLORS).map(([name, c]) => {
  const ld = codes.get(c.ldraw);
  const status = !ld ? "missing" : ld.endsWith(hex(c.rgb)) ? "ok" : "rgb differs";
  return { name, ldraw: c.ldraw, ldconfig: ld ?? null, rgb: hex(c.rgb), status };
});

const bad = [...parts.filter((p) => p.status !== "ok"), ...colors.filter((c) => c.status !== "ok")];
const report = {
  checked: new Date().toISOString().slice(0, 10),
  source: `${MIRROR} (LDraw library mirror; LDConfig.ldr for colours)`,
  notChecked: "Whether every part is produced in every colour listed (needs BrickLink or Rebrickable data, which could not be reached). The engine limits colours per part with the hand-made rules in catalog.ts (brickAvailable, slopeAvailable).",
  summary: { parts: parts.length, partsOk: parts.filter((p) => p.status === "ok").length, colors: colors.length, colorsOk: colors.filter((c) => c.status === "ok").length },
  problems: bad,
  parts,
  colors,
};
mkdirSync("docs", { recursive: true });
writeFileSync("docs/parts-check.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary), bad.length ? `\nproblems:\n${bad.map((b) => JSON.stringify(b)).join("\n")}` : "\nall parts and colours found in LDraw");
process.exit(bad.length ? 1 : 0);
