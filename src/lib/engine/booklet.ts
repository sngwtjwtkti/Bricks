/** Instruction booklet as a PDF: cover, parts page, numbered steps with new parts highlighted. */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BASEPLATES, rgbOf } from "./catalog";
import { partsList, type Model } from "./build";
import { renderModel, renderPartIcon, type Drawing } from "./render";
import type { Element } from "./design";
import { extraParts } from "./extras";
import { encodePng } from "./png";
import { renderImage, type RasterOptions } from "./raster";

const A4: [number, number] = [595.28, 841.89];
const INK = rgb(0.12, 0.12, 0.14);
const MUTED = rgb(0.42, 0.42, 0.46);
const ACCENT = rgb(0.96, 0.62, 0.04);

/** Standard PDF fonts only cover Latin-1; replace anything else so the booklet never fails. */
const safe = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

function drawDrawing(page: PDFPage, d: Drawing, x: number, yTop: number, boxW: number, boxH: number, cap = 2.2) {
  if (!d.prims.length) return;
  const sc = Math.min(boxW / d.width, boxH / d.height, cap);
  const ox = x + (boxW - d.width * sc) / 2;
  const oy = yTop - (boxH - d.height * sc) / 2;
  for (const p of d.prims) {
    const path = "M " + p.pts.map(([px, py]) => `${(px * sc).toFixed(2)} ${(py * sc).toFixed(2)}`).join(" L ") + (p.t === "poly" ? " Z" : "");
    if (p.t === "poly") {
      page.drawSvgPath(path, {
        x: ox, y: oy,
        color: rgb(p.fill[0] / 255, p.fill[1] / 255, p.fill[2] / 255),
        borderColor: p.stroke ? rgb(p.stroke[0] / 255, p.stroke[1] / 255, p.stroke[2] / 255) : undefined,
        borderWidth: p.stroke ? 0.35 : 0,
      });
    } else {
      page.drawSvgPath(path, { x: ox, y: oy, borderColor: rgb(p.stroke[0] / 255, p.stroke[1] / 255, p.stroke[2] / 255), borderWidth: 0.5 });
    }
  }
}

function header(page: PDFPage, bold: PDFFont, font: PDFFont, brand: string, n: number) {
  page.drawText(safe(brand), { x: 40, y: A4[1] - 30, size: 9, font: bold, color: MUTED });
  page.drawText(String(n), { x: A4[0] - 50, y: 24, size: 9, font, color: MUTED });
}

/** Scenes with placed parts (minifigures, plants, dragon...) are drawn with the shaded 3D renderer. */
async function picture(pdf: PDFDocument, model: Model, o: RasterOptions) {
  return pdf.embedPng(encodePng(renderImage(model, { yaw: -30, pitch: 30, ...o })));
}

function drawPicture(page: PDFPage, img: Awaited<ReturnType<PDFDocument["embedPng"]>>, x: number, yTop: number, boxW: number, boxH: number) {
  const sc = Math.min(boxW / img.width, boxH / img.height);
  const w = img.width * sc, h = img.height * sc;
  page.drawImage(img, { x: x + (boxW - w) / 2, y: yTop - h - (boxH - h) / 2, width: w, height: h });
}

export async function makeBooklet(model: Model, opts: { prompt: string; brand: string; url?: string }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const scene = !!model.extras?.length;
  pdf.setTitle(safe(`${model.title} - building instructions`));
  pdf.setProducer(safe(opts.brand));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let pageNo = 1;
  const [W, H] = A4;

  // ---------- cover ----------
  const cover = pdf.addPage(A4);
  cover.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: ACCENT });
  cover.drawText(safe(opts.brand), { x: 40, y: H - 50, size: 12, font: bold, color: MUTED });
  cover.drawText(safe(model.title), { x: 40, y: H - 90, size: 28, font: bold, color: INK, maxWidth: W - 80 });
  cover.drawText(safe(`Made from the idea: "${opts.prompt.slice(0, 110)}"`), { x: 40, y: H - 115, size: 10.5, font, color: MUTED, maxWidth: W - 80 });
  cover.drawText(safe(`${model.pieceCount} pieces  -  ${model.steps.length + (model.baseplate ? 1 : 0)} steps`), { x: 40, y: H - 132, size: 10.5, font, color: MUTED });
  if (scene) drawPicture(cover, await picture(pdf, model, { width: 1100, height: 800, ss: 2 }), 40, H - 160, W - 80, H - 260);
  else drawDrawing(cover, renderModel(model.elements, { baseplate: model.baseplate }), 40, H - 160, W - 80, H - 260);
  cover.drawText(safe("Bricks compatible with major brick brands. Not made, sponsored or endorsed by the LEGO Group."), { x: 40, y: 52, size: 8, font, color: MUTED });
  if (opts.url) cover.drawText(safe(`See it in 3D: ${opts.url}`), { x: 40, y: 38, size: 8, font, color: MUTED });
  header(cover, bold, font, "", pageNo++);

  // ---------- parts page ----------
  const parts = partsList(model);
  const proto = new Map<string, Element>();
  for (const e of model.elements) if (!proto.has(`${e.part}|${e.color}`)) proto.set(`${e.part}|${e.color}`, e);
  let page = pdf.addPage(A4);
  header(page, bold, font, opts.brand, pageNo++);
  page.drawText("Parts in this kit", { x: 40, y: H - 70, size: 18, font: bold, color: INK });
  let px = 40, py = H - 100;
  for (const p of parts) {
    if (py < 80) {
      page = pdf.addPage(A4);
      header(page, bold, font, opts.brand, pageNo++);
      py = H - 70;
    }
    const e = proto.get(`${p.part}|${p.color}`);
    if (e) drawDrawing(page, renderPartIcon(e, 9), px, py, 56, 50, 1.4);
    else if (BASEPLATES[16].part === p.part || BASEPLATES[32].part === p.part) {
      page.drawRectangle({ x: px + 6, y: py - 44, width: 44, height: 40, color: rgb(0.3, 0.62, 0.29), borderColor: INK, borderWidth: 0.5 });
    } else {
      const [r, g, b] = rgbOf(p.color);
      page.drawCircle({ x: px + 28, y: py - 24, size: 14, color: rgb(r / 255, g / 255, b / 255), borderColor: INK, borderWidth: 0.5 });
    }
    page.drawText(`${p.qty}x`, { x: px + 62, y: py - 18, size: 12, font: bold, color: INK });
    page.drawText(safe(p.name), { x: px + 62, y: py - 31, size: 7.5, font, color: INK });
    page.drawText(safe(`${p.color}  -  #${p.part}`), { x: px + 62, y: py - 41, size: 7, font, color: MUTED });
    px += 175;
    if (px > W - 160) {
      px = 40;
      py -= 66;
    }
  }

  // ---------- steps: two per page ----------
  const total = model.steps.length + (model.baseplate ? 1 : 0);
  const half = (H - 60) / 2;
  let slot = 0;
  let stepNo = 1;
  const visible = new Set<number>();
  const newPage = () => {
    page = pdf.addPage(A4);
    header(page, bold, font, opts.brand, pageNo++);
    slot = 0;
  };
  newPage();
  const visibleX = new Set<number>();
  const drawStep = async (newIds: number[], showBase: boolean, newX: number[] = [], label?: string) => {
    if (slot === 2) newPage();
    const top = H - 40 - slot * half;
    if (slot === 1) page.drawLine({ start: { x: 40, y: top + 4 }, end: { x: W - 40, y: top + 4 }, thickness: 0.4, color: rgb(0.85, 0.85, 0.87) });
    page.drawText(String(stepNo), { x: 40, y: top - 36, size: 30, font: bold, color: INK });
    page.drawText(`/ ${total}`, { x: 40 + bold.widthOfTextAtSize(String(stepNo), 30) + 6, y: top - 36, size: 10, font, color: MUTED });
    // new parts call-out
    const counts = new Map<string, { e: Element; n: number }>();
    for (const i of newIds) {
      const e = model.elements[i];
      const k = `${e.part}|${e.color}|${e.w}x${e.d}|${e.dir}`;
      const c = counts.get(k) ?? { e, n: 0 };
      c.n++;
      counts.set(k, c);
    }
    // placed parts in this step (minifigure parts, plants...), listed by name
    const xcounts = new Map<string, { name: string; color: string; n: number }>();
    for (const i of newX) {
      const ex = model.extras?.[i];
      if (!ex) continue;
      for (const p of extraParts(ex)) {
        const k = `${p.part}|${p.color}`;
        const c = xcounts.get(k) ?? { name: p.name, color: p.color, n: 0 };
        c.n += p.qty;
        xcounts.set(k, c);
      }
    }
    const slots = counts.size + xcounts.size;
    let cx = 120;
    page.drawRectangle({ x: 112, y: top - 62, width: Math.min(W - 152, Math.max(80, Math.min(5, slots) * 78 + (slots > 5 ? 50 : 0))), height: 56, color: rgb(0.97, 0.97, 0.98), borderColor: rgb(0.88, 0.88, 0.9), borderWidth: 0.5 });
    let shown = 0;
    for (const { e, n } of counts.values()) {
      if (shown === 5) break;
      drawDrawing(page, renderPartIcon(e, 8), cx, top - 10, 44, 42, 1.2);
      page.drawText(`${n}x`, { x: cx + 46, y: top - 32, size: 10, font: bold, color: INK });
      cx += 78;
      shown++;
    }
    for (const { name, color, n } of xcounts.values()) {
      if (shown === 5) break;
      const [r, g, b] = rgbOf(color);
      page.drawCircle({ x: cx + 12, y: top - 30, size: 9, color: rgb(r / 255, g / 255, b / 255), borderColor: INK, borderWidth: 0.4 });
      page.drawText(`${n}x`, { x: cx + 26, y: top - 26, size: 10, font: bold, color: INK });
      page.drawText(safe(name.slice(0, 16)), { x: cx + 26, y: top - 38, size: 5.5, font, color: MUTED });
      cx += 78;
      shown++;
    }
    if (slots > 5) page.drawText(`+${slots - 5} more`, { x: cx, y: top - 32, size: 9, font, color: MUTED });
    if (label) page.drawText(safe(label.toUpperCase()), { x: 40, y: top - 52, size: 7, font: bold, color: ACCENT, maxWidth: 70 });
    for (const i of newIds) visible.add(i);
    for (const i of newX) visibleX.add(i);
    if (scene) {
      const img = await picture(pdf, model, { width: 520, height: 360, ss: 1, shadows: false, ao: false, outline: 0.5, visible, visibleExtras: visibleX, highlight: new Set(newIds), highlightExtras: new Set(newX) });
      drawPicture(page, img, 40, top - 72, W - 80, half - 86);
    } else {
      const d = renderModel(model.elements, { visible, highlight: new Set(newIds), baseplate: model.baseplate, showBaseplate: showBase });
      drawDrawing(page, d, 40, top - 72, W - 80, half - 86, 2.0);
    }
    slot++;
    stepNo++;
  };
  if (model.baseplate) await drawStep([], true);
  for (let i = 0; i < model.steps.length; i++) await drawStep(model.steps[i], !!model.baseplate, model.stepExtras?.[i] ?? [], model.stepLabels?.[i]);

  // ---------- finish ----------
  const end = pdf.addPage(A4);
  header(end, bold, font, opts.brand, pageNo++);
  end.drawText("All done!", { x: 40, y: H - 80, size: 26, font: bold, color: INK });
  end.drawText(safe("Share your build with us. Missing a piece? Report it from your order page and we'll send it free."), { x: 40, y: H - 105, size: 10.5, font, color: MUTED, maxWidth: W - 80 });
  if (scene) drawPicture(end, await picture(pdf, model, { width: 1100, height: 800, ss: 2, yaw: 40 }), 40, H - 140, W - 80, H - 240);
  else drawDrawing(end, renderModel(model.elements, { baseplate: model.baseplate }), 40, H - 140, W - 80, H - 240);
  return pdf.save();
}
