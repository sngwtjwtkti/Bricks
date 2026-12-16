import { BASEPLATES, COLORS } from "./catalog";
import { partsList, type Model } from "./build";
import { describeExtra, extraParts, footprint, type Extra } from "./extras";
import { ldrawFile } from "./parts";
import { elementRot, placeInBox, RY_LD } from "./partgeo";
import { realExtraParts } from "./extras-real";


const fmt = (v: number) => String(Math.round(v * 1000) / 1000);
const line = (color: string, m: number[], file: string) => `1 ${ldrawColor(color)} ${fmt(m[9])} ${fmt(m[10])} ${fmt(m[11])} ${m.slice(0, 9).map(fmt).join(" ")} ${file}.dat`;

/**
 * Placed parts. Minifigures, plants, plates, tiles and rocks go in part by part at their real positions
 * (the same placement the 3D view draws); other placed parts go in at their spot with approximate offsets.
 */
function extraLines(e: Extra): string[] {
  const real = realExtraParts(e);
  if (real) return [`0 // ${describeExtra(e)}`, ...real.map((p) => line(p.color, p.m, ldrawFile(p.part)))];
  const [w, d] = footprint(e);
  const cx = (e.x + w / 2) * 20, cz = -(e.y + d / 2) * 20, y = -8 * Math.max(0, e.z);
  const out = [`0 // ${describeExtra(e)} (sub-part positions approximate)`];
  let lift = 0;
  for (const p of extraParts(e)) for (let k = 0; k < p.qty; k++) {
    out.push(`1 ${ldrawColor(p.color)} ${cx} ${y - lift} ${cz} ${RY_LD[FACE[((e.r % 4) + 4) % 4]].join(" ")} ${ldrawFile(p.part)}.dat`);
    if (e.t === "minifig") lift += 12;
  }
  return out;
}

const ldrawColor = (c: string) => COLORS[c as keyof typeof COLORS]?.ldraw ?? 16;
const FACE = [0, 3, 2, 1];

/**
 * LDraw model in the library's own axes: x = studs * 20, -y up (24 LDU per brick), and the front of
 * the model (our +y) is LDraw -z, so left and right are kept. Each part sits where its real shape
 * fills its footprint (the same placement the 3D view and booklet use).
 */
export function toLdr(model: Model, author = "Wishbrick"): string {
  const lines = [`0 ${model.title}`, "0 Name: model.ldr", `0 Author: ${author}`, "0 !LDRAW_ORG Unofficial_Model"];
  if (model.baseplate) {
    const n = model.baseplate.size;
    lines.push(`1 ${ldrawColor(model.baseplate.color)} ${n * 10} 0 ${-n * 10} 1 0 0 0 1 0 0 0 1 ${ldrawFile(BASEPLATES[n].part)}.dat`, "0 STEP");
  }
  for (const [si, step] of model.steps.entries()) {
    for (const i of model.stepExtras?.[si] ?? []) if (model.extras?.[i]) lines.push(...extraLines(model.extras[i]));
    for (const i of step) {
      const e = model.elements[i];
      const file = ldrawFile(e.part);
      const rot = elementRot(e);
      const at = placeInBox(file, rot, e.x, e.y, e.w, e.d, -24 * e.z) ?? [(e.x + e.w / 2) * 20, -24 * (e.z + 1), -(e.y + e.d / 2) * 20];
      lines.push(line(e.color, [...rot, ...at], file));
    }
    lines.push("0 STEP");
  }
  return lines.join("\n") + "\n";
}

export function toCsv(model: Model): string {
  const rows = [["part", "name", "color", "bricklink_color_id", "ldraw_color_id", "qty"]];
  for (const p of partsList(model)) rows.push([p.part, p.name, p.color, String(p.bricklinkColor), String(p.ldrawColor), String(p.qty)]);
  return rows.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\n") + "\n";
}

/** BrickLink wanted-list XML (also accepted by Webrick's part-list upload). */
export function toBrickLinkXml(model: Model): string {
  const items = partsList(model)
    .map((p) => `<ITEM><ITEMTYPE>P</ITEMTYPE><ITEMID>${p.part}</ITEMID><COLOR>${p.bricklinkColor}</COLOR><MINQTY>${p.qty}</MINQTY></ITEM>`)
    .join("");
  return `<INVENTORY>${items}</INVENTORY>\n`;
}
