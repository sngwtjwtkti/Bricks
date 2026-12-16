/**
 * Bakes real part shapes from the official LDraw parts library into small mesh files the 3D view,
 * the booklet and the previews draw from, so every part looks exactly like the part that ships
 * (real studs, tubes, slopes, hair pieces, leaves...) and parts sit on each other the way they do
 * in the box.
 *
 *   npx tsx scripts/bake-parts.mts            -> public/parts/<ldraw file>.json for every part in
 *                                               src/lib/engine/library.ts and the engine catalog
 *
 * Source: the LDraw library mirror on GitHub (gkjohnson/ldraw-parts-library), cached in $LDRAW_CACHE.
 * Each file: { v: 1, title, bbox: [minX,minY,minZ,maxX,maxY,maxZ] (LDU), pos: base64 Float32 xyz per
 * vertex (LDU, LDraw axes: -y up), col: base64 Int16 per triangle (-1 = the part's own colour, else an
 * LDraw colour code) }. Low-resolution primitives (p/8) are used where they exist to keep files small.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LIBRARY } from "../src/lib/engine/library";
import { ALL_PARTS } from "../src/lib/engine/catalog";
import { ldrawFile } from "../src/lib/engine/parts";

const MIRROR = "https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/complete/ldraw";
const CACHE = process.env.LDRAW_CACHE || "/tmp/ldparts";
mkdirSync(CACHE, { recursive: true });
const OUT = "public/parts";
mkdirSync(OUT, { recursive: true });

function get(rel: string): string | null {
  const local = join(CACHE, rel.replace(/\//g, "__"));
  if (existsSync(local)) {
    const t = readFileSync(local, "utf8");
    return t === "404" ? null : t;
  }
  try {
    const t = execFileSync("curl", ["-sfL", "--max-time", "30", `${MIRROR}/${rel}`], { encoding: "utf8", maxBuffer: 64 << 20 });
    writeFileSync(local, t);
    return t;
  } catch {
    writeFileSync(local, "404");
    return null;
  }
}

/** Find a sub-file the way LDraw tools do: parts/, then p/ (low-res p/8 first for primitives). */
function resolve(name: string): string | null {
  const n = name.replace(/\\/g, "/").toLowerCase();
  const tries = n.startsWith("s/") ? [`parts/${n}`] : n.startsWith("8/") || n.startsWith("48/") ? [`p/${n}`] : [`parts/${n}`, `p/8/${n}`, `p/${n}`];
  for (const t of tries) {
    const txt = get(t);
    if (txt) return txt;
  }
  return null;
}

type Mat = number[]; // 12: a b c d e f g h i x y z  (LDraw order: x y z a b c d e f g h i)
const ID: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const apply = (m: Mat, x: number, y: number, z: number) => [m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]];
function mul(a: Mat, b: Mat): Mat {
  const r = new Array(12).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  const t = apply(a, b[9], b[10], b[11]);
  r[9] = t[0]; r[10] = t[1]; r[11] = t[2];
  return r;
}

const memo = new Map<string, string | null>();
function flatten(name: string, m: Mat, color: number, pos: number[], col: number[], depth = 0) {
  if (depth > 12) return;
  const key = name.toLowerCase();
  if (!memo.has(key)) memo.set(key, resolve(name));
  const txt = memo.get(key);
  if (!txt) { missing.add(name); return; }
  const inherit = (c: number) => (c === 16 ? color : c === 24 ? color : c);
  for (const raw of txt.split(/\r?\n/)) {
    const t = raw.trim().split(/\s+/);
    if (t[0] === "1" && t.length >= 15) {
      const c = inherit(Number(t[1]));
      const v = t.slice(2, 14).map(Number);
      const sub: Mat = [v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], v[0], v[1], v[2]];
      flatten(t.slice(14).join(" "), mul(m, sub), c, pos, col, depth + 1);
    } else if (t[0] === "3" && t.length >= 11) {
      const c = inherit(Number(t[1]));
      const v = t.slice(2, 11).map(Number);
      for (let k = 0; k < 9; k += 3) pos.push(...apply(m, v[k], v[k + 1], v[k + 2]));
      col.push(c);
    } else if (t[0] === "4" && t.length >= 14) {
      const c = inherit(Number(t[1]));
      const v = t.slice(2, 14).map(Number);
      const p = [0, 3, 6, 9].map((k) => apply(m, v[k], v[k + 1], v[k + 2]));
      pos.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
      col.push(c, c);
    }
  }
}

const missing = new Set<string>();
const MAIN = -1;
const files = new Set<string>([...ALL_PARTS.filter((p) => p.kind !== "baseplate").map((p) => ldrawFile(p.part)), ...LIBRARY.map((p) => p.ldraw)]);
const index: Record<string, { title: string; bbox: number[]; tris: number }> = {};
let total = 0;
for (const f of [...files].sort()) {
  const head = get(`parts/${f}.dat`);
  if (!head) { console.log("missing part", f); continue; }
  const pos: number[] = [], col: number[] = [];
  memo.clear();
  flatten(`${f}.dat`, ID, MAIN, pos, col);
  const bbox = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { bbox[k] = Math.min(bbox[k], pos[i + k]); bbox[3 + k] = Math.max(bbox[3 + k], pos[i + k]); }
  const title = head.split("\n")[0].replace(/^0\s+/, "").trim();
  const b64 = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
  const json = JSON.stringify({ v: 1, title, bbox: bbox.map((v) => Math.round(v * 100) / 100), pos: b64(new Float32Array(pos)), col: b64(new Int16Array(col)) });
  writeFileSync(join(OUT, `${f}.json`), json);
  index[f] = { title, bbox: bbox.map((v) => Math.round(v * 100) / 100), tris: col.length };
  total += json.length;
}
writeFileSync("src/lib/engine/part-index.json", JSON.stringify(index, null, 0) + "\n");
console.log(`baked ${Object.keys(index).length} parts, ${(total / 1e6).toFixed(1)} MB`, missing.size ? `\nmissing sub-files: ${[...missing].slice(0, 20).join(", ")}` : "");
