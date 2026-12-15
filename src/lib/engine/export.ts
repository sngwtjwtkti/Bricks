import { BASEPLATES, COLORS } from "./catalog";
import { partsList, type Model } from "./build";
import { describeExtra, extraParts, footprint, type Extra } from "./extras";
import { ldrawFile } from "./parts";

const RY4 = ["1 0 0 0 1 0 0 0 1", "0 0 1 0 1 0 -1 0 0", "-1 0 0 0 1 0 0 0 -1", "0 0 -1 0 1 0 1 0 0"];

/** Placed parts (minifigures, plants, windows...) go in at their spot; sub-part offsets are approximate. */
function extraLines(e: Extra): string[] {
  const [w, d] = footprint(e);
  const cx = (e.x + w / 2) * 20, cz = (e.y + d / 2) * 20, y = -8 * Math.max(0, e.z);
  const out = [`0 // ${describeExtra(e)} (sub-part positions approximate)`];
  let lift = 0;
  for (const p of extraParts(e)) for (let k = 0; k < p.qty; k++) {
    out.push(`1 ${ldrawColor(p.color)} ${cx} ${y - lift} ${cz} ${RY4[((e.r % 4) + 4) % 4]} ${ldrawFile(p.part)}.dat`);
    if (e.t === "minifig") lift += 12;
  }
  return out;
}

const ROT: Record<string, string> = {
  none: "1 0 0 0 1 0 0 0 1",
  "-y": "1 0 0 0 1 0 0 0 1",
  "+y": "-1 0 0 0 1 0 0 0 -1",
  "+x": "0 0 -1 0 1 0 1 0 0",
  "-x": "0 0 1 0 1 0 -1 0 0",
};

const ldrawColor = (c: string) => COLORS[c as keyof typeof COLORS]?.ldraw ?? 16;

/**
 * LDraw model: x = studs*20, -y up (24 LDU per brick), LDraw z = our y.
 * Assumption carried from the proof: slope and curve parts face -Z in their default orientation.
 */
export function toLdr(model: Model, author = "Wishbrick"): string {
  const lines = [`0 ${model.title}`, "0 Name: model.ldr", `0 Author: ${author}`, "0 !LDRAW_ORG Unofficial_Model"];
  if (model.baseplate) {
    const n = model.baseplate.size;
    lines.push(`1 ${ldrawColor(model.baseplate.color)} ${n * 10} 0 ${n * 10} ${ROT.none} ${ldrawFile(BASEPLATES[n].part)}.dat`, "0 STEP");
  }
  for (const [si, step] of model.steps.entries()) {
    for (const i of model.stepExtras?.[si] ?? []) if (model.extras?.[i]) lines.push(...extraLines(model.extras[i]));
    for (const i of step) {
      const e = model.elements[i];
      const cx = (e.x + e.w / 2) * 20, cz = (e.y + e.d / 2) * 20;
      let m: string;
      if (e.kind === "brick") m = e.w >= e.d ? ROT.none : ROT["+x"];
      else if (e.kind === "ridge") m = e.dir === "+y" ? ROT["-y"] : ROT["+x"];
      else m = ROT[e.dir ?? "none"];
      lines.push(`1 ${ldrawColor(e.color)} ${cx} ${-24 * (e.z + 1)} ${cz} ${m} ${ldrawFile(e.part)}.dat`);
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
