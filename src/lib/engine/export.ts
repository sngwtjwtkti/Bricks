import { BASEPLATES, COLORS } from "./catalog";
import { partsList, type Model } from "./build";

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
    lines.push(`1 ${ldrawColor(model.baseplate.color)} ${n * 10} 0 ${n * 10} ${ROT.none} ${BASEPLATES[n].part}.dat`, "0 STEP");
  }
  for (const step of model.steps) {
    for (const i of step) {
      const e = model.elements[i];
      const cx = (e.x + e.w / 2) * 20, cz = (e.y + e.d / 2) * 20;
      let m: string;
      if (e.kind === "brick") m = e.w >= e.d ? ROT.none : ROT["+x"];
      else if (e.kind === "ridge") m = e.dir === "+y" ? ROT["-y"] : ROT["+x"];
      else m = ROT[e.dir ?? "none"];
      lines.push(`1 ${ldrawColor(e.color)} ${cx} ${-24 * (e.z + 1)} ${cz} ${m} ${e.part}.dat`);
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
