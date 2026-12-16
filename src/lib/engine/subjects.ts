/**
 * Subject library for the free designer (no AI call): landmarks, buildings, vehicles, animals and
 * everyday objects, each a parametric build sized to the kit tier. A lexicon of several hundred
 * words points at these builders; words for kinds of place (museum, hotel, bakery...) get a named
 * building, and a subject nobody knows becomes a brick sign with its name, never a random scene.
 *
 * Every builder only uses the blueprint's shape operations (and a few scene operations), so the
 * normal builder turns it into real LDraw parts and checks that everything connects.
 */
import { TIERS, applyBlueprint, type Blueprint, type Op, type Tier } from "./blueprint";
import { assemble } from "./design";
import type { Fig } from "./extras";

type C = string;
interface Ctx {
  W: number; // footprint in studs (square)
  H: number; // height limit in layers
  k: number; // scale: 1 small, ~1.4 medium, ~1.9 large
  c: C[]; // colours named in the prompt, in order
  tier: Tier;
}
interface Out {
  ops: Op[];
  baseplate?: Blueprint["baseplate"];
  summary: string;
}
type Builder = (t: Ctx) => Out;

const R = Math.round;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: C): Op =>
  ({ op: "box", x0: R(x0), x1: R(x1), y0: R(y0), y1: R(y1), z0: R(z0), z1: R(z1), color }) as Op;
const cyl = (cx: number, cy: number, r: number, z0: number, z1: number, color: C): Op =>
  ({ op: "cylinder", cx, cy, r, z0: R(z0), z1: R(z1), color }) as Op;
const cone = (cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, color: C): Op =>
  ({ op: "cone", cx, cy, r0, r1, z0: R(z0), z1: R(z1), color }) as Op;
const ell = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: C): Op =>
  ({ op: "ellipsoid", cx, cy, cz, rx, ry, rz, color }) as Op;
const paint = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: C): Op =>
  ({ op: "paint", x0: R(x0), x1: R(x1), y0: R(y0), y1: R(y1), z0: R(z0), z1: R(z1), color }) as Op;
const remove = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Op =>
  ({ op: "remove", x0: R(x0), x1: R(x1), y0: R(y0), y1: R(y1), z0: R(z0), z1: R(z1) }) as Op;
const smooth = (colors: C[], minZ: number, curved = false): Op => ({ op: "smooth", colors, curved, minZ: R(minZ) }) as Op;
const hollowOp = (wall: number, minZ = 0): Op => ({ op: "hollow", wall, minZ }) as Op;
const hcyl = (axis: "x" | "y", c: number, cz: number, r: number, a0: number, a1: number, color: C): Op =>
  ({ op: "hcylinder", axis, c, cz, r, a0: R(a0), a1: R(a1), color }) as Op;

/** A flat picture standing up (x across, z up, rows top first), extruded `depth` studs along y. */
function picture(x: number, y: number, z: number, rows: string[], key: Record<string, C>, depth: number, label?: string): Op {
  const bottomUp = [...rows].reverse();
  const layers = bottomUp.map((row) => Array.from({ length: depth }, () => row.slice(0, 32)));
  return { op: "voxels", x, y, z, layers: layers.slice(0, 24), key, label } as Op;
}
/** A picture scaled up by an integer factor (each character becomes f x f). */
function scalePic(rows: string[], f: number): string[] {
  if (f <= 1) return rows;
  return rows.flatMap((r) => Array.from({ length: f }, () => [...r].map((ch) => ch.repeat(f)).join("")));
}

const pick = (t: Ctx, i: number, dflt: C) => t.c[i] ?? dflt;
const mid = (t: Ctx) => t.W / 2;

// ------------------------------------------------------------------------------------------
// landmarks and buildings
// ------------------------------------------------------------------------------------------

const lighthouse: Builder = (t) => {
  const S = t.W, cx = S / 2, cy = S / 2;
  const a = pick(t, 0, "red"), b = pick(t, 1, "white");
  const H = Math.min(t.H - 1, R(t.H * 0.95));
  const r = Math.max(1.6, 1.55 * t.k);
  const isl = S / 2 - 1.5;
  // a rocky island: a sand beach ring, mottled rock, a grassy top with the tower on it
  const ops: Op[] = [
    cyl(cx, cy, isl, 0, 0, "tan"),
    cyl(cx, cy, isl - 1.4, 0, 1, "dark gray"),
    { op: "paint", x0: 0, x1: S, y0: R(cy), y1: S, z0: 1, z1: 1, color: "light gray" } as Op,
    cyl(cx, cy, isl - 3, 2, 2, "bright green"),
  ];
  const base = 3;
  const towerTop = H - R(3.5 * t.k);
  const band = 2;
  ops.push(cyl(cx, cy, r + 0.8, base, base, "dark gray")); // plinth
  for (let z = base + 1; z <= towerTop; z++) {
    const f = (z - base) / Math.max(1, towerTop - base);
    ops.push(cyl(cx, cy, r * (1.05 - 0.15 * f), z, z, Math.floor((z - base - 1) / band) % 2 ? b : a));
  }
  ops.push(cyl(cx, cy, r + 1.1, towerTop + 1, towerTop + 1, "dark gray")); // gallery deck
  const lamp = Math.max(1, R(t.k));
  ops.push(cyl(cx, cy, r * 0.8, towerTop + 2, towerTop + 1 + lamp, "trans clear")); // lantern glazing
  ops.push(cyl(cx, cy, 0.9, towerTop + 2, towerTop + 1 + lamp, "trans yellow")); // the light inside
  ops.push(cyl(cx, cy, r * 0.95, towerTop + 2 + lamp, towerTop + 2 + lamp, "black")); // cap ring
  ops.push(cone(cx, cy, r * 0.85, 0.5, towerTop + 3 + lamp, H, a));
  ops.push(smooth([a], towerTop + 3 + lamp));
  for (const [px, py] of [[cx - isl + 1.5, cy + 2], [cx + isl - 3, cy - 3], [cx - 2, cy + isl - 2.5]]) ops.push({ op: "prop", t: "rock", x: R(px), y: R(py), color: "dark gray", g: "island" } as Op);
  if (t.tier !== "small") {
    ops.push({ op: "building", x: R(cx + r + 1.5), y: R(cy - 4), w: 6, d: 6, floors: 1, wall: "white", trim: "dark gray", roof: "dark gray", door: "+y", label: "Keeper's house" } as Op);
    ops.push({ op: "figure", x: R(cx - r - 3), y: R(cy + r + 1), facing: "+y", fig: { torso: "dark blue", legs: "dark blue", hat: "cap", hatColor: "dark blue", beard: "white", hold: "lantern" } } as Op);
  }
  ops.push(smooth(["bright green"], 2, true)); // last, so nothing stands on the rounded edge
  return { ops, baseplate: { size: S >= 24 ? 32 : 16, color: "medium azure" }, summary: "A striped lighthouse on a rocky island with a grassy top, a glazed lantern room with the light inside, a gallery and a keeper's cottage." };
};

const latticeTower: Builder = (t) => {
  // Eiffel-style iron tower: four 2x2 legs leaning in (a 2x2 leg still overlaps itself when it
  // steps one stud in), arches, two platforms and a spire
  const col = pick(t, 0, "dark tan");
  const S = Math.min(t.W, R(14 * t.k));
  const H = t.H - 1;
  const o = (t.W - S) / 2;
  const ops: Op[] = [];
  const p1 = R(H * 0.25), p2 = R(H * 0.52), top = R(H * 0.8);
  const half = (z: number) => {
    const f = z / top;
    return Math.max(1.5, (S / 2) * (1 - 0.85 * Math.pow(f, 0.55)));
  };
  const ctr = R(o + S / 2);
  let prevLo = -99;
  for (let z = 0; z <= top; z++) {
    // whole studs, and never more than one stud further in than the layer below
    const lo = Math.max(R(ctr - half(z)), prevLo < -50 ? -99 : prevLo);
    const loS = Math.min(lo, prevLo < -50 ? lo : prevLo + 1);
    prevLo = loS;
    const L0 = loS, H0 = 2 * ctr - loS - 1;
    if (H0 - L0 <= 4 || z === p1 || z === p2 || z === p1 - 1) {
      ops.push(box(L0, H0, L0, H0, z, z, z === p1 || z === p2 ? "dark brown" : col));
      if (H0 - L0 > 6 && (z === p1 || z === p2)) ops.push(remove(L0 + 3, H0 - 3, L0 + 3, H0 - 3, z, z));
    } else {
      for (const [x, y] of [[L0, L0], [H0 - 1, L0], [L0, H0 - 1], [H0 - 1, H0 - 1]]) ops.push(box(x, x + 1, y, y + 1, z, z, col));
    }
  }
  const c = R(o + S / 2) - 1;
  ops.push(box(c, c + 1, c, c + 1, top + 1, H - 2, col), box(c, c, c, c, H - 1, H, "light gray"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "bright green" }, summary: "A tall iron lattice tower on four leaning legs, with two viewing platforms and a pointed spire." };
};

const pyramid: Builder = (t) => {
  const col = pick(t, 0, "tan");
  const S = t.W - 2, n = Math.min(R(S / 2), t.H - 1);
  const ops: Op[] = [];
  for (let z = 0; z < n; z++) ops.push(box(1 + z, S - z, 1 + z, S - z, z, z, col));
  ops.push(smooth([col], 0));
  ops.push(remove(R(S / 2) - 1, R(S / 2) + 1, S, S, 0, 1));
  ops.push(box(R(S / 2) - 1, R(S / 2) + 1, S, S, 0, 0, "dark tan"));
  if (t.tier !== "small") ops.push({ op: "prop", t: "palm tree", x: 0, y: t.W - 3 } as Op);
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "tan" }, summary: "A great stepped pyramid with smooth sloped faces, a doorway and a palm tree." };
};

const clockTower: Builder = (t) => {
  const wall = pick(t, 0, "dark tan"), roof = pick(t, 1, "dark green");
  const w = Math.max(4, R(4 * t.k) + (R(4 * t.k) % 2)), H = t.H - 1;
  const x0 = R(mid(t) - w / 2), x1 = x0 + w - 1;
  const ops: Op[] = [box(x0 - 1, x1 + 1, x0 - 1, x1 + 1, 0, 1, "light gray")];
  const clockZ = R(H * 0.6), roofZ = clockZ + R(2.5 * t.k);
  ops.push(box(x0, x1, x0, x1, 2, roofZ, wall));
  for (let z = 3; z < clockZ - 1; z += 3) ops.push(paint(x0 + 1, x1 - 1, x1, x1, z, z + 1, "trans light blue"), paint(x0, x0, x0 + 1, x1 - 1, z, z + 1, "trans light blue"));
  // clock faces on the front and the side
  const cw = Math.max(2, w - 2);
  ops.push(paint(x0 + 1, x0 + cw, x1, x1, clockZ, clockZ + cw - 1, "white"), paint(x0, x0, x0 + 1, x0 + cw, clockZ, clockZ + cw - 1, "white"));
  ops.push(paint(R(x0 + 1 + cw / 2 - 0.5), R(x0 + 1 + cw / 2 - 0.5), x1, x1, clockZ, clockZ + R(cw / 2), "black"));
  ops.push(paint(x0 + 1, x0 + cw, x1, x1, clockZ + cw, clockZ + cw, "pearl gold"));
  const z = roofZ + 1, r0 = w / 2 + 0.4;
  ops.push(cone(mid(t), mid(t), r0, 0.6, z, H - 1, roof));
  ops.push(box(mid(t) - 0.5, mid(t) - 0.5, mid(t) - 0.5, mid(t) - 0.5, H, H, "pearl gold"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "light gray" }, summary: "A tall stone clock tower with clock faces, rows of windows and a green spire." };
};

const skyscraper: Builder = (t) => {
  const wall = pick(t, 0, "medium blue"), frame = pick(t, 1, "light gray");
  const H = t.H - 1, w = R(6 * t.k), x0 = R(mid(t) - w / 2), x1 = x0 + w - 1;
  const ops: Op[] = [box(x0 - 1, x1 + 1, x0 - 1, x1 + 1, 0, 1, "dark gray")];
  const steps = [R(H * 0.55), R(H * 0.78), R(H * 0.9)];
  let a = x0, b = x1, z0 = 2;
  for (const top of steps) {
    ops.push(box(a, b, a, b, z0, top, frame));
    for (let z = z0; z <= top; z++) if ((z - z0) % 2 === 0) ops.push(paint(a, b, a, b, z, z, z === top ? frame : "trans light blue"));
    ops.push(paint(a, a, a, a, z0, top, frame), paint(b, b, a, a, z0, top, frame), paint(a, a, b, b, z0, top, frame), paint(b, b, b, b, z0, top, frame));
    z0 = top + 1; a += 1; b -= 1;
    if (b - a < 1) break;
  }
  const c = mid(t) - 0.5;
  ops.push(box(c, c, c, c, z0, H, "light gray"), box(c, c, c, c, H, H, "trans red"));
  ops.push(paint(x0 - 1, x1 + 1, x0 - 1, x1 + 1, 1, 1, wall));
  if (t.tier !== "small") ops.push({ op: "vehicle", kind: "taxi", x: 1, y: t.W - 7, facing: "+x" } as Op);
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "dark gray" }, summary: "A stepped glass skyscraper with window bands, setbacks and an antenna with a red light." };
};

const bridge: Builder = (t) => {
  const col = pick(t, 0, "red"), S = t.W;
  const deck = R(S * 0.3), ty0 = R(S / 2 - 2), ty1 = ty0 + 3;
  const ops: Op[] = [];
  const towers = [R(S * 0.25), R(S * 0.75) - 2];
  const top = Math.min(t.H - 1, deck + R(8 * t.k));
  for (const tx of towers) {
    ops.push(box(tx, tx + 1, ty0, ty0 + 1, 0, top, col), box(tx, tx + 1, ty1 - 1, ty1, 0, top, col));
    ops.push(box(tx, tx + 1, ty0, ty1, top - 1, top, col), box(tx, tx + 1, ty0, ty1, deck + R((top - deck) / 2), deck + R((top - deck) / 2), col));
  }
  // piers in the water at the ends, then the deck across everything
  ops.push(box(0, 1, ty0, ty1, 0, deck - 1, "light gray"), box(S - 2, S - 1, ty0, ty1, 0, deck - 1, "light gray"));
  ops.push(box(0, S - 1, ty0, ty1, deck, deck, "dark gray"), paint(0, S - 1, ty0, ty0, deck, deck, col), paint(0, S - 1, ty1, ty1, deck, deck, col));
  // hanger cables as thin columns from the deck up toward the towers' tops
  for (let x = 2; x < S - 2; x += 2) {
    const nearest = Math.min(...towers.map((tx) => Math.abs(x - tx)));
    const h = Math.max(0, R((top - deck - 1) * (1 - nearest / (S * 0.3))));
    if (h > 0 && !towers.some((tx) => x >= tx && x <= tx + 1)) ops.push(box(x, x, ty0, ty0, deck + 1, deck + h, col), box(x, x, ty1, ty1, deck + 1, deck + h, col));
  }
  return { ops, baseplate: { size: S >= 24 ? 32 : 16, color: "medium azure" }, summary: "A suspension bridge over the water: two tall towers, hanger cables and a road deck on stone piers." };
};

const windmill: Builder = (t) => {
  const wall = pick(t, 0, "white"), roof = pick(t, 1, "dark red");
  const cx = mid(t), cy = mid(t) - 1, H = t.H - 1, r = 2.6 * t.k;
  const capZ = R(H * 0.62);
  const ops: Op[] = [cone(cx, cy, r, r * 0.7, 0, capZ, wall)];
  ops.push(paint(R(cx) - 1, R(cx), R(cy + r * 0.6), R(cy + r * 1.2), 0, 2, "reddish brown"));
  ops.push(cone(cx, cy, r * 0.85, 0.5, capZ + 1, Math.min(H, capZ + R(2.5 * t.k)), roof));
  // a 2x2 axle comes out of the front of the cap; the sails are a cross, each arm two studs thick
  const front = R(cy + r * 0.7), hz = capZ - 1, hx = R(cx) - 1;
  const arm = Math.min(R(4.5 * t.k), hz - 2, R(t.W / 2) - 3);
  ops.push(box(hx, hx + 1, front - 2, front + 1, hz - 1, hz, "reddish brown"));
  ops.push(box(hx, hx + 1, front + 1, front + 1, hz - 1 - arm, hz + arm, "tan"));
  ops.push(box(hx - arm, hx + 1 + arm, front + 1, front + 1, hz - 1, hz, "tan"));
  ops.push(paint(hx, hx + 1, front + 1, front + 1, hz - 1, hz, "reddish brown"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "bright green" }, summary: "A tapered windmill with a red cap, a door and four big sails." };
};

const temple: Builder = (t) => {
  const stone = pick(t, 0, "white"), roof = pick(t, 1, stone);
  const L = t.W - 2, D = R(L * 0.62), y0 = R((t.W - D) / 2);
  const ops: Op[] = [box(1, L, y0, y0 + D - 1, 0, 0, "light gray"), box(2, L - 1, y0 + 1, y0 + D - 2, 1, 1, stone)];
  const colH = Math.min(R(5 * t.k), t.H - 6);
  for (let x = 2; x <= L - 1; x += 2) for (const y of [y0 + 1, y0 + D - 2]) ops.push(box(x, x, y, y, 2, 1 + colH, stone));
  for (let y = y0 + 3; y <= y0 + D - 4; y += 2) for (const x of [2, L - 1]) ops.push(box(x, x, y, y, 2, 1 + colH, stone));
  const zb = 2 + colH;
  ops.push(box(2, L - 1, y0 + 1, y0 + D - 2, zb, zb, stone), paint(2, L - 1, y0 + D - 2, y0 + D - 2, zb, zb, "dark tan"));
  let a = y0 + 1, b = y0 + D - 2, z = zb + 1;
  while (b - a >= 3 && z < t.H) {
    ops.push({ op: "slope", x: 2, y: a, z, width: L - 2, dir: "-y", color: roof } as Op, { op: "slope", x: 2, y: b, z, width: L - 2, dir: "+y", color: roof } as Op);
    ops.push(box(2, L - 1, a + 1, b - 1, z, z, roof));
    a++; b--; z++;
  }
  if (z < t.H) ops.push({ op: "ridge", x: 2, y: a, z, width: L - 2, axis: "y", color: roof } as Op);
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "tan" }, summary: "A classical temple with rows of columns, a stepped base and a low pitched roof." };
};

const pagoda: Builder = (t) => {
  const wall = pick(t, 0, "red"), roof = pick(t, 1, "dark green");
  const ops: Op[] = [];
  let w = t.W - 2 - (t.W % 2), z = 0;
  const floorH = Math.max(2, R(1.6 * t.k));
  const shrink = t.k > 1.5 ? 4 : 2;
  while (w >= 4 && z + floorH + 2 < t.H - 1) {
    const a = R(mid(t) - w / 2), b = a + w - 1;
    // walls one stud in from the roof edge, then a two-layer roof that overhangs by one stud
    ops.push(box(a + 1, b - 1, a + 1, b - 1, z, z + floorH - 1, wall));
    ops.push(paint(R(mid(t)) - 1, R(mid(t)), b - 1, b - 1, z, z + floorH - 2, "pearl gold"));
    z += floorH;
    ops.push(box(a, b, a, b, z, z, roof), box(a + 1, b - 1, a + 1, b - 1, z + 1, z + 1, roof));
    z += 2;
    w -= shrink;
  }
  ops.push(smooth([roof], 1));
  ops.push(box(mid(t) - 0.5, mid(t) - 0.5, mid(t) - 0.5, mid(t) - 0.5, z, Math.min(t.H - 1, z + 2), "pearl gold"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "dark tan" }, summary: "A tiered pagoda with flared green roofs, red walls and a golden finial." };
};

const igloo: Builder = (t) => {
  const r = t.W / 2 - 2, c = mid(t);
  const ops: Op[] = [ell(c, c, 0, r, r, r / 1.2, "white"), remove(0, t.W, 0, t.W, -1, -1)];
  ops.push(ell(c, c, 0, r - 1.2, r - 1.2, r / 1.2 - 1, "trans clear"));
  ops.push(remove(R(c) - 2, R(c) + 1, R(c), t.W, 0, 2));
  ops.push(box(R(c) - 2, R(c) + 1, R(c + r) - 1, R(c + r) + 2, 0, 2, "white"), remove(R(c) - 1, R(c), R(c + r) - 2, R(c + r) + 2, 0, 1));
  ops.push(paint(0, t.W, 0, t.W, 0, 20, "white"));
  ops.push({ op: "figure", x: R(c) + 3, y: t.W - 2, facing: "+y", fig: { torso: "orange", legs: "dark blue", hat: "hood", hatColor: "orange" } } as Op);
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "white" }, summary: "A round snow-block igloo with an entrance tunnel and an explorer outside." };
};

const leaningTower: Builder = (t) => {
  const col = pick(t, 0, "white");
  const H = t.H - 1, r = 2.2 * t.k, c = mid(t);
  const ops: Op[] = [];
  const lean = Math.min(2.5 * t.k, t.W / 2 - r - 1);
  const tiers = 6;
  for (let z = 0; z <= H; z++) {
    const off = (lean * z) / H;
    const rr = z > H - 3 ? r * 0.7 : r;
    ops.push(cyl(c + off, c, rr, z, z, col));
    if (z % Math.max(2, R(H / tiers)) === 0 && z > 0 && z < H - 3) ops.push(cyl(c + off, c, rr + 0.5, z, z, col));
  }
  ops.push(box(R(c) - 1, R(c), R(c + r) - 1, R(c + r) - 1, 0, 1, "black"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "bright green" }, summary: "A round white bell tower with ringed galleries, leaning to one side." };
};

const domePalace: Builder = (t) => {
  const wall = pick(t, 0, "white"), dome = pick(t, 1, wall);
  const S = t.W, b = R(S * 0.22), e = S - 1 - b;
  const h = Math.max(3, R(t.H * 0.32));
  const ops: Op[] = [box(1, S - 2, 1, S - 2, 0, 0, "light gray"), box(b, e, b, e, 1, h, wall)];
  ops.push(remove(R(S / 2) - 1, R(S / 2), e, e, 1, h - 2), box(R(S / 2) - 1, R(S / 2), e - 1, e - 1, 1, h - 2, "dark azure"));
  const rr = (e - b) / 2 - 0.3;
  ops.push(ell(S / 2, S / 2, h + 1, rr, rr, Math.min(rr * 1.15, t.H - h - 4), dome), remove(0, S, 0, S, 0, h));
  ops.push(box(1, S - 2, 1, S - 2, 0, 0, "light gray"), box(b, e, b, e, 1, h, wall), remove(R(S / 2) - 1, R(S / 2), e, e, 1, h - 2), box(R(S / 2) - 1, R(S / 2), e - 1, e - 1, 1, h - 2, "dark azure"));
  ops.push(hollowOp(2, 1), smooth([dome], h + 1, true));
  const topZ = Math.min(t.H - 1, h + 1 + R(Math.min(rr * 1.15, t.H - h - 4)));
  ops.push(box(S / 2 - 0.5, S / 2 - 0.5, S / 2 - 0.5, S / 2 - 0.5, topZ, topZ, "pearl gold"));
  const mh = Math.min(t.H - 2, h + R(4 * t.k));
  for (const [x, y] of [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]]) ops.push(box(x, x, y, y, 1, mh, wall), box(x, x, y, y, mh + 1, mh + 1, "pearl gold"));
  return { ops, baseplate: { size: S >= 24 ? 32 : 16, color: "light gray" }, summary: "A white palace with a great round dome, an arched gateway and four slender minarets." };
};

const church: Builder = (t) => {
  const wall = pick(t, 0, "light gray"), roof = pick(t, 1, "dark gray");
  const S = t.W, L = S - 4, w = Math.min(8, R(6 * t.k)) - (Math.min(8, R(6 * t.k)) % 2);
  const y0 = R(S / 2 - w / 2);
  const ops: Op[] = [{ op: "building", x: 2, y: y0, w: L - 7 - ((L - 7) % 2), d: w, floors: R(t.k) >= 2 ? 2 : 1, wall, roof, door: "+x", glass: "trans dark blue" } as Op];
  const tx = L - 2, tw = 4; // the bell tower stands clear of the nave's roof
  const top = Math.min(t.H - 1, R(t.H * 0.95));
  const ts = R(top * 0.55);
  ops.push(box(tx, tx + tw - 1, y0 + w / 2 - 2, y0 + w / 2 + 1, 0, ts, wall));
  ops.push(remove(tx + tw - 1, tx + tw - 1, y0 + w / 2 - 1, y0 + w / 2, 0, 2), box(tx + tw - 2, tx + tw - 2, y0 + w / 2 - 1, y0 + w / 2, 0, 2, "reddish brown"));
  ops.push(paint(tx + tw - 1, tx + tw - 1, y0 + w / 2 - 1, y0 + w / 2, ts - 2, ts - 1, "trans dark blue"));
  ops.push(cone(tx + tw / 2, y0 + w / 2, tw / 2 + 0.2, 0.4, ts + 1, top, roof));
  return { ops, baseplate: { size: S >= 24 ? 32 : 16, color: "bright green" }, summary: "A stone church with a long nave, stained glass windows and a tall pointed bell tower." };
};

const colosseum: Builder = (t) => {
  const col = pick(t, 0, "tan");
  const c = mid(t), r = t.W / 2 - 1.5, H = Math.min(t.H - 1, R(5 * t.k) + 2);
  const ops: Op[] = [];
  // a ring of stone with arches cut all round and a sandy arena floor
  const inner = r - 2;
  for (let z = 0; z <= H; z++) {
    // ring = outer cylinder minus inner: write ring cells directly via a voxel layer
    const rows: string[] = [];
    for (let y = 0; y < t.W; y++) {
      let row = "";
      for (let x = 0; x < t.W; x++) {
        const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
        const onRing = d <= r && d > inner;
        const ang = Math.atan2(y + 0.5 - c, x + 0.5 - c);
        const arch = (z % 3 === 1) && Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 28) % 2 === 0 && d > r - 1;
        const broken = z > H - 2 && ang > 0.3 && ang < 1.9;
        row += onRing && !broken ? (arch ? "o" : "#") : z === 0 && d <= inner ? "s" : ".";
      }
      rows.push(row);
    }
    ops.push({ op: "voxels", x: 0, y: 0, z, layers: [rows], key: { "#": col, o: "dark tan", s: "tan" } } as Op);
  }
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "dark tan" }, summary: "A round stone arena with tiers of arches, a sandy floor and one broken side." };
};

const arch: Builder = (t) => {
  const col = pick(t, 0, "light gray");
  const L = t.W - 4, D = Math.max(3, R(3 * t.k)), H = Math.min(t.H - 1, R(L * 0.9));
  const y0 = R(mid(t) - D / 2);
  const ops: Op[] = [box(2, L + 1, y0, y0 + D - 1, 0, H, col)];
  const aw = Math.max(2, R(L * 0.36)), ax = R(2 + (L - aw) / 2);
  ops.push(remove(ax, ax + aw - 1, y0, y0 + D - 1, 0, R(H * 0.6)));
  ops.push(paint(2, L + 1, y0, y0 + D - 1, H, H, "dark tan"), paint(2, L + 1, y0 + D - 1, y0 + D - 1, R(H * 0.75), R(H * 0.75), "white"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "light gray" }, summary: "A grand triumphal arch with a tall central opening and a carved frieze." };
};

const volcano: Builder = (t) => {
  const c = mid(t), H = Math.min(t.H - 2, R(t.W * 0.5));
  const ops: Op[] = [cone(c, c, t.W / 2 - 0.6, 2.2, 0, H, "dark gray"), cone(c, c, 2.2, 1.2, H - 1, H, "trans orange")];
  ops.push(paint(0, t.W, 0, t.W, 0, 1, "dark brown"), hollowOp(2, 1), smooth(["dark gray"], 1));
  for (let z = R(H * 0.3); z < H; z += 2) ops.push(paint(R(c) - 1 + ((z / 2) % 2), R(c) - 1 + ((z / 2) % 2), 0, t.W, z, z + 1, "trans orange"));
  ops.push(box(R(c) - 1, R(c), R(c) - 1, R(c), H, Math.min(t.H - 1, H + 1), "trans red"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "dark brown" }, summary: "A smoking volcano with glowing lava running down its slopes." };
};

const treehouse: Builder = (t) => {
  const c = mid(t), H = t.H - 1;
  const deckZ = R(H * 0.4);
  const w = Math.max(6, t.W - 8 - (t.W % 2));
  const ops: Op[] = [box(R(c) - 2, R(c) + 1, R(c) - 2, R(c) + 1, 0, H - 4, "reddish brown")];
  ops.push(box(2, t.W - 3, 2, t.W - 3, deckZ - 1, deckZ, "dark tan"));
  const wallTop = deckZ + 4;
  for (let z = deckZ + 1; z <= wallTop; z++) ops.push(box(3, 3 + w - 1, 3, 3, z, z, "tan"), box(3, 3, 3, 8, z, z, "tan"), box(3 + w - 1, 3 + w - 1, 3, 8, z, z, "tan"), box(3, 3 + w - 1, 8, 8, z, z, "tan"));
  ops.push(remove(R(c) - 1, R(c), 8, 8, deckZ + 1, deckZ + 3), paint(4, 5, 8, 8, deckZ + 2, deckZ + 3, "trans light blue"));
  // the leafy crown rests on the cabin walls and the trunk
  ops.push(ell(c, c, wallTop + 3, t.W / 2 - 1, t.W / 2 - 1, 3.5 * Math.min(1.3, t.k), "green"), remove(0, t.W, 0, t.W, 0, wallTop));
  ops.push(box(R(c) - 2, R(c) + 1, R(c) - 2, R(c) + 1, 0, H - 4, "reddish brown"), box(2, t.W - 3, 2, t.W - 3, deckZ - 1, deckZ, "dark tan"));
  for (let z = deckZ + 1; z <= wallTop; z++) ops.push(box(3, 3 + w - 1, 3, 3, z, z, "tan"), box(3, 3, 3, 8, z, z, "tan"), box(3 + w - 1, 3 + w - 1, 3, 8, z, z, "tan"), box(3, 3 + w - 1, 8, 8, z, z, "tan"));
  ops.push(remove(R(c) - 1, R(c), 8, 8, deckZ + 1, deckZ + 3), paint(4, 5, 8, 8, deckZ + 2, deckZ + 3, "trans light blue"));
  ops.push(hollowOp(2, wallTop + 2), smooth(["green"], wallTop + 2));
  ops.push(box(t.W - 4, t.W - 4, t.W - 3, t.W - 3, 0, deckZ - 2, "reddish brown"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "bright green" }, summary: "A treehouse: a thick trunk, a wooden deck, a cabin with a door and a window, a ladder and a leafy crown." };
};

// ------------------------------------------------------------------------------------------
// vehicles and machines not in the vehicle builder
// ------------------------------------------------------------------------------------------

const train: Builder = (t) => {
  const body = pick(t, 0, "dark green"), trim = pick(t, 1, "red");
  const L = t.W - 2, y0 = R(mid(t) - 3);
  const ops: Op[] = [];
  for (let x = 1; x < L; x += 4) ops.push(box(x, x + 1, y0, y0, 0, 1, "black"), box(x, x + 1, y0 + 5, y0 + 5, 0, 1, "black"));
  ops.push(box(0, L, y0 + 1, y0 + 4, 1, 1, "dark gray"), box(0, L, y0, y0 + 5, 2, 2, trim));
  const cab = R(L * 0.3);
  ops.push(hcyl("x", y0 + 2.5, 4.5, 2.4, cab + 1, L - 1, body), remove(0, L + 2, 0, t.W, 0, 2));
  ops.push(box(0, L, y0, y0 + 5, 2, 2, trim), box(0, L, y0 + 1, y0 + 4, 1, 1, "dark gray"));
  ops.push(box(0, cab, y0, y0 + 5, 3, 7, body), remove(1, cab - 1, y0, y0 + 5, 5, 6), box(0, 0, y0, y0 + 5, 5, 6, body));
  ops.push(paint(1, cab - 1, y0, y0, 5, 6, "trans light blue"), box(0, cab, y0, y0 + 5, 8, 8, "black"));
  ops.push(box(L - 3, L - 2, y0 + 2, y0 + 3, 7, 9, "black"), box(L, L, y0 + 2, y0 + 3, 4, 4, "trans yellow"));
  ops.push(box(R(L * 0.6), R(L * 0.6) + 1, y0 + 2, y0 + 3, 7, 7, "pearl gold"));
  return { ops, summary: "A steam locomotive with a round boiler, a cab with windows, a smoke stack and a headlamp." };
};

const submarine: Builder = (t) => {
  const body = pick(t, 0, "yellow");
  const L = t.W - 2, c = mid(t), r = 2.2 * t.k;
  const ops: Op[] = [hcyl("x", c, r + 0.2, r, 1, L - 2, body), ell(L - 2, c, r + 0.2, 2, r, r / 1.2, body), ell(1, c, r + 0.2, 1.5, r * 0.8, r / 1.4, body)];
  const tz = R(2 * r);
  ops.push(box(R(L * 0.45), R(L * 0.45) + 2, R(c) - 1, R(c), tz, tz + 2, body), box(R(L * 0.45) + 1, R(L * 0.45) + 1, R(c) - 1, R(c) - 1, tz + 3, tz + 4, "dark gray"));
  for (let x = R(L * 0.3); x < L - 3; x += 3) ops.push(paint(x, x, 0, t.W, R(r), R(r), "trans light blue"));
  ops.push(box(0, 0, R(c) - 1, R(c), R(r) - 1, R(r) + 1, "dark gray"));
  return { ops, summary: "A round deep-sea submarine with portholes, a conning tower, a periscope and a propeller." };
};

const ufo: Builder = (t) => {
  const body = pick(t, 0, "light gray"), glow = pick(t, 1, "trans neon green");
  const c = mid(t), r = t.W / 2 - 1;
  const prof = [0.3, 0.3, 0.42, 0.56, 0.7, 0.84, 0.95, 1, 0.86, 0.62];
  const ops: Op[] = prof.map((f, z) => cyl(c, c, Math.max(1.5, r * f), z, z, z < 2 ? "dark gray" : body));
  ops.push(cone(c, c, r * 0.45, r * 0.2, prof.length, prof.length + R(2 * t.k), "trans light blue"));
  for (let a = 0; a < 8; a++) {
    const x = R(c + Math.cos((a * Math.PI) / 4) * (r - 0.6) - 0.5), y = R(c + Math.sin((a * Math.PI) / 4) * (r - 0.6) - 0.5);
    ops.push(paint(x, x, y, y, 7, 7, glow));
  }
  ops.push(hollowOp(2, 3));
  return { ops, summary: "A flying saucer with glowing lights round the rim and a clear dome on top." };
};

const balloon: Builder = (t) => {
  const a = pick(t, 0, "red"), b = pick(t, 1, "yellow");
  const c = mid(t), r = Math.min(t.W / 2 - 1, 4.5 * t.k), H = t.H - 1;
  const cz = H - r / 1.2;
  const ops: Op[] = [box(R(c) - 2, R(c) + 1, R(c) - 2, R(c) + 1, 0, 1, "reddish brown")];
  for (const [dx, dy] of [[-2, -2], [1, -2], [-2, 1], [1, 1]]) ops.push(box(R(c) + dx, R(c) + dx, R(c) + dy, R(c) + dy, 2, R(cz - r / 1.2) + 1, "dark gray"));
  ops.push(ell(c, c, cz, r, r, r / 1.2, a));
  for (let i = 0; i < 6; i += 2) ops.push(paint(0, t.W, R(c - r + i * (r / 3)), R(c - r + i * (r / 3)), 0, H, b), paint(R(c - r + i * (r / 3)), R(c - r + i * (r / 3)), 0, t.W, 0, H, b));
  ops.push(paint(0, t.W, 0, t.W, 0, 1, "reddish brown"), paint(0, t.W, 0, t.W, 2, R(cz - r / 1.2) + 1, "dark gray"));
  ops.push(hollowOp(2, R(cz - r / 1.2) + 3), smooth([a, b], R(cz)));
  return { ops, summary: "A hot air balloon with a striped envelope, ropes and a wicker basket." };
};

const motorbike: Builder = (t) => {
  const body = pick(t, 0, "red");
  const f = Math.max(1, R(t.k));
  const pic = scalePic([
    "....hh.....",
    "...hbbbbb..",
    ".kkbbbbbbs.",
    "wwwkkk.wwww",
    "ww.w...w.ww",
    "wwww...wwww",
  ], f);
  return { ops: [picture(1, R(mid(t) - f), 0, pic, { b: body, h: "black", k: "dark gray", s: "trans clear", w: "black" }, 2 * f)], summary: "A sporty motorbike with big wheels, a fairing, a seat and handlebars." };
};

// ------------------------------------------------------------------------------------------
// animals not in the animal builder
// ------------------------------------------------------------------------------------------

const bird: Builder = (t) => {
  // parrot / eagle / owl / generic bird standing on a perch
  const body = pick(t, 0, "red"), wing = pick(t, 1, "blue");
  const f = t.k >= 1.8 ? 2 : 1;
  const pic = scalePic([
    "...bbb..",
    "..bebbo.",
    "..bbbbo.",
    ".wbbbb..",
    "wwbbbb..",
    "wwbbbb..",
    "wwbbb...",
    ".wbbb...",
    "..yy....",
    "tttttttt",
    "...pp...",
    "...pp...",
  ], f);
  return { ops: [box(R(mid(t)) - 3 * f, R(mid(t)) + 3 * f, R(mid(t)) - f, R(mid(t)) + f, 0, 0, "dark brown"), picture(R(mid(t) - 4 * f), R(mid(t) - 2 * f), 1, pic, { b: body, w: wing, e: "black", o: "yellow", y: "yellow", t: "reddish brown", p: "reddish brown" }, 4 * f), smooth([body], R(6 * f))], summary: "A bright bird perched on a branch, with folded wings, an eye and a hooked beak." };
};

const penguin: Builder = (t) => {
  const c = mid(t), k = t.k;
  const ops: Op[] = [ell(c, c, 3.5 * k, 3 * k, 2.6 * k, 3.6 * k, "black"), ell(c, c + 0.8 * k, 3.4 * k, 2.2 * k, 2 * k, 3 * k, "white"), ell(c, c, 8 * k, 2.1 * k, 2 * k, 1.8 * k, "black")];
  ops.push(remove(0, t.W, 0, t.W, -2, -1), box(R(c) - 2, R(c) - 1, R(c), R(c) + 2, 0, 0, "orange"), box(R(c), R(c) + 1, R(c), R(c) + 2, 0, 0, "orange"));
  ops.push(box(R(c) - 1, R(c), R(c + 2 * k), R(c + 2 * k) + 1, R(8 * k) - 1, R(8 * k) - 1, "orange"), paint(R(c) - 2, R(c) + 1, R(c + 1.5 * k), t.W, R(8 * k), R(8 * k), "white"));
  ops.push(paint(R(c) - 2, R(c) - 2, 0, t.W, R(8.5 * k), R(8.5 * k), "black"), smooth(["black"], 2));
  return { ops, summary: "A round penguin with a white front, flippers, an orange beak and feet." };
};

const fish: Builder = (t) => {
  // shark / whale / dolphin / fish on a stand
  const body = pick(t, 0, "medium blue"), belly = pick(t, 1, "white");
  const L = t.W - 2, c = mid(t), r = 2.4 * t.k;
  const z = R(r + 2);
  const ops: Op[] = [box(R(L / 2) - 1, R(L / 2), R(c) - 1, R(c), 0, z - R(r) + 1, "dark gray"), box(R(L / 2) - 3, R(L / 2) + 2, R(c) - 2, R(c) + 1, 0, 0, "dark gray")];
  ops.push(ell(L * 0.45, c, z, L * 0.38, r * 0.85, r / 1.15, body), paint(0, t.W, 0, t.W, 0, z - R(r * 0.4), belly));
  ops.push(paint(0, t.W, 0, t.W, 0, z - R(r * 0.8) + 1, body));
  ops.push(box(R(L * 0.45) - 1, R(L * 0.45), R(c) - 1, R(c), z + R(r / 1.2), z + R(r / 1.2) + R(1.5 * t.k), body));
  ops.push(box(L - 2, L - 1, R(c) - 1, R(c), z - R(t.k * 1.5), z + R(t.k * 1.5), body), box(L - 4, L - 3, R(c) - 1, R(c), z - R(t.k), z + R(t.k), body));
  ops.push(paint(R(L * 0.12), R(L * 0.12), 0, t.W, z + 1, z + 1, "black"));
  ops.push(smooth([body], z));
  return { ops, summary: "A sleek sea creature on a display stand, with a dorsal fin, a tail and a pale belly." };
};

const turtle: Builder = (t) => {
  const shell = pick(t, 0, "dark green"), skin = pick(t, 1, "bright green");
  const c = mid(t), k = t.k;
  const ops: Op[] = [];
  for (const [dx, dy] of [[-3, -3], [2, -3], [-3, 2], [2, 2]]) ops.push(box(R(c + dx * k), R(c + dx * k) + 1, R(c + dy * k), R(c + dy * k) + 1, 0, 1, skin));
  ops.push(ell(c, c, 2, 4.6 * k, 4 * k, 2.8 * k, shell), remove(0, t.W, 0, t.W, -3, 0));
  for (const [dx, dy] of [[-3, -3], [2, -3], [-3, 2], [2, 2]]) ops.push(box(R(c + dx * k), R(c + dx * k) + 1, R(c + dy * k), R(c + dy * k) + 1, 0, 1, skin));
  ops.push(box(R(c + 4.4 * k), R(c + 4.4 * k) + R(2 * k), R(c) - 1, R(c), 1, 3, skin), paint(R(c + 4.4 * k) + R(2 * k), R(c + 4.4 * k) + R(2 * k), R(c) - 1, R(c) - 1, 3, 3, "black"));
  ops.push(paint(0, t.W, 0, t.W, 2, 2, "dark tan"), smooth([shell], 2));
  return { ops, summary: "A turtle with a domed shell, four legs and a head peeking out." };
};

const snake: Builder = (t) => {
  const col = pick(t, 0, "bright green"), spot = pick(t, 1, "yellow");
  const c = mid(t), r = t.W / 2 - 2;
  const ops: Op[] = [];
  const layers = Math.min(5, R(3 * t.k));
  for (let i = 0; i < layers; i++) {
    const rr = r - i * 1.3;
    const rows: string[] = [];
    for (let y = 0; y < t.W; y++) {
      let row = "";
      for (let x = 0; x < t.W; x++) {
        const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
        row += d <= rr + 0.5 && d >= rr - 2.1 ? ((x * 3 + y + i) % 7 === 0 ? "s" : "g") : ".";
      }
      rows.push(row);
    }
    ops.push({ op: "voxels", x: 0, y: 0, z: i, layers: [rows], key: { g: col, s: spot } } as Op);
  }
  const hx = R(c + r - layers * 1.3 - 1), hz = layers;
  ops.push(box(hx - 1, hx, R(c) - 1, R(c), hz, hz + R(2 * t.k), col), box(hx - 1, hx + 2, R(c) - 1, R(c), hz + R(2 * t.k) + 1, hz + R(2 * t.k) + 2, col));
  ops.push(paint(hx + 1, hx + 1, R(c) - 1, R(c) - 1, hz + R(2 * t.k) + 2, hz + R(2 * t.k) + 2, "black"), box(hx + 3, hx + 3, R(c) - 1, R(c) - 1, hz + R(2 * t.k) + 1, hz + R(2 * t.k) + 1, "red"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "tan" }, summary: "A coiled snake with spots on a sandy base, its head raised and a red tongue." };
};

const butterfly: Builder = (t) => {
  const a = pick(t, 0, "bright pink"), b = pick(t, 1, "dark azure");
  const f = t.k >= 1.8 ? 2 : 1;
  const pic = scalePic([
    "aa.....aa",
    "aab.k.baa",
    "aaabkbaaa",
    ".aaakaaa.",
    "..bakab..",
    ".aaakaaa.",
    ".aa.k.aa.",
    "....k....",
  ], f);
  const x0 = R(mid(t) - 4.5 * f);
  return { ops: [box(x0 + 2 * f, x0 + 6 * f, R(mid(t)) - 1, R(mid(t)), 0, 0, "dark green"), picture(x0, R(mid(t)) - 1, 1, pic, { a, b, k: "black" }, 2)], summary: "A butterfly with patterned wings on a leafy stand." };
};

const frog: Builder = (t) => {
  const col = pick(t, 0, "bright green");
  const c = mid(t), k = t.k;
  const ops: Op[] = [ell(c, c, 2, 3.6 * k, 3 * k, 2.4 * k, col), remove(0, t.W, 0, t.W, -3, -1)];
  // eyes sit on top of the head, over the body so they are held by its studs
  const ez = R(2 + 2.4 * k) - 1, ey = R(c + 1.2 * k) - 1;
  for (const dx of [-1.6, 1.6]) ops.push(box(R(c + dx * k) - 1, R(c + dx * k), ey, ey + 1, ez, ez + 1, "white"), paint(R(c + dx * k) - 1, R(c + dx * k), ey + 1, ey + 1, ez + 1, ez + 1, "black"));
  ops.push(box(R(c - 3.8 * k), R(c - 2.2 * k), R(c - 1), R(c + 1), 0, 0, col), box(R(c + 2.2 * k), R(c + 3.8 * k), R(c - 1), R(c + 1), 0, 0, col));
  ops.push(paint(R(c) - 2, R(c) + 1, R(c + 3 * k) - 1, t.W, R(2 * k), R(2 * k), "dark red"));
  return { ops, summary: "A round frog with big bulging eyes, a wide mouth and back legs ready to jump." };
};

const octopus: Builder = (t) => {
  const col = pick(t, 0, "dark purple");
  const c = mid(t), k = t.k, L = Math.min(R(4.5 * k), R(t.W / 2) - 1);
  const ops: Op[] = [];
  // four long arms and four short ones, two studs wide and two layers thick, curling up at the tips
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x0 = R(c) - 1 + Math.min(0, dx * L), x1 = R(c) + Math.max(0, dx * L), y0 = R(c) - 1 + Math.min(0, dy * L), y1 = R(c) + Math.max(0, dy * L);
    ops.push(box(dx ? x0 : R(c) - 1, dx ? x1 : R(c), dy ? y0 : R(c) - 1, dy ? y1 : R(c), 0, 1, col));
    const tx = dx > 0 ? x1 - 1 : dx < 0 ? x0 : R(c) - 1, ty = dy > 0 ? y1 - 1 : dy < 0 ? y0 : R(c) - 1;
    ops.push(box(tx, tx + 1, ty, ty + 1, 2, 3, col));
  }
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) ops.push(box(R(c + dx * 2.5 * k) - 1, R(c + dx * 2.5 * k), R(c + dy * 2.5 * k) - 1, R(c + dy * 2.5 * k), 0, 1, col));
  ops.push(cyl(c, c, 2.6 * k, 0, 3, col), ell(c, c, 3 + 3 * k, 3 * k, 3 * k, 3.2 * k, col), remove(0, t.W, 0, t.W, -4, -1));
  for (const dx of [-1.3, 1.3]) ops.push(paint(R(c + dx * k) - 1, R(c + dx * k), 0, t.W, R(3 + 2 * k), R(3 + 2 * k), "white"));
  ops.push(hollowOp(2, 4), smooth([col], 4));
  return { ops, summary: "An octopus with a round head, big eyes and eight curling arms." };
};

// ------------------------------------------------------------------------------------------
// everyday objects
// ------------------------------------------------------------------------------------------

const guitar: Builder = (t) => {
  const body = pick(t, 0, "red");
  const f = t.k >= 1.8 ? 2 : 1;
  const pic = scalePic([
    "..kk..",
    "..kk..",
    "...n..",
    "...n..",
    "...n..",
    "...n..",
    ".bbnb.",
    "bbbnbb",
    "bbkkbb",
    ".bbbb.",
    "bbbbbb",
    "bbbbbb",
    ".bbbb.",
  ], f);
  return { ops: [box(R(mid(t)) - 4 * f, R(mid(t)) + 3 * f, R(mid(t)) - 2 * f, R(mid(t)) + 2 * f, 0, 0, "black"), picture(R(mid(t) - 3 * f), R(mid(t)) - f, 1, pic, { b: body, n: "reddish brown", k: "black" }, 2 * f)], summary: "An electric guitar on a stand, with a sound hole, a long neck and a headstock." };
};

const piano: Builder = (t) => {
  const col = pick(t, 0, "black");
  const L = R(10 * t.k), D = Math.max(4, R(4 * t.k)), x0 = R(mid(t) - L / 2), y0 = R(mid(t) - D / 2) - 1;
  const kz = 3, top = R(kz + 3 * t.k);
  const ops: Op[] = [box(x0, x0 + L - 1, y0, y0 + 1, 0, top, col)]; // the upright body
  ops.push(box(x0, x0 + 1, y0 + 2, y0 + D, 0, kz, col), box(x0 + L - 2, x0 + L - 1, y0 + 2, y0 + D, 0, kz, col)); // cheeks
  ops.push(box(x0 + 2, x0 + L - 3, y0 + 2, y0 + 3, kz - 1, kz - 1, col), box(x0 + 2, x0 + L - 3, y0 + 2, y0 + 3, kz, kz, "white"));
  for (let x = x0 + 2; x <= x0 + L - 3; x += 2) ops.push(paint(x, x, y0 + 2, y0 + 2, kz, kz, "black"));
  ops.push(box(x0, x0 + L - 1, y0, y0 + 2, top + 1, top + 1, col));
  const sx = R(mid(t)) - 2;
  ops.push(box(sx, sx + 3, y0 + D + 2, y0 + D + 3, 0, 1, "reddish brown"), box(sx, sx + 3, y0 + D + 2, y0 + D + 3, 2, 2, "dark red"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "dark tan" }, summary: "An upright piano with black and white keys and a cushioned stool, on a wooden floor." };
};

const cake: Builder = (t) => {
  const icing = pick(t, 0, "bright pink"), sponge = pick(t, 1, "white");
  const c = mid(t), r = t.W / 2 - 1.5;
  const ops: Op[] = [cyl(c, c, r + 1, 0, 0, "white"), cyl(c, c, r, 1, 3, sponge), cyl(c, c, r, 4, 4, icing), cyl(c, c, r * 0.65, 5, 7, sponge), cyl(c, c, r * 0.65, 8, 8, icing)];
  for (let a = 0; a < 6; a++) {
    const x = R(c + Math.cos((a * Math.PI) / 3) * r * 0.35) - 0.5, y = R(c + Math.sin((a * Math.PI) / 3) * r * 0.35) - 0.5;
    ops.push(box(x, x, y, y, 9, 10, ["red", "yellow", "medium azure"][a % 3]), box(x, x, y, y, 11, 11, "trans orange"));
  }
  for (let a = 0; a < 12; a++) ops.push(paint(R(c + Math.cos((a * Math.PI) / 6) * (r - 0.5)), R(c + Math.cos((a * Math.PI) / 6) * (r - 0.5)), R(c + Math.sin((a * Math.PI) / 6) * (r - 0.5)), R(c + Math.sin((a * Math.PI) / 6) * (r - 0.5)), 4, 4, "red"));
  return { ops: ops.map((o) => ("z1" in o && (o as { z1: number }).z1 >= t.H ? { ...o, z1: t.H - 1 } : o)) as Op[], summary: "A two-tier birthday cake with icing, cherries and lit candles." };
};

const mug: Builder = (t) => {
  const col = pick(t, 0, "white"), drink = pick(t, 1, "reddish brown");
  const c = mid(t), r = Math.min(t.W / 2 - 3, 3.5 * t.k), h = Math.min(t.H - 2, R(6 * t.k));
  const ops: Op[] = [cyl(c, c, r, 0, h, col), cyl(c, c, r - 1, h, h, drink)];
  const hx = R(c + r);
  ops.push(box(hx, hx + 1, R(c) - 1, R(c), 2, 2, col), box(hx + 1, hx + 1, R(c) - 1, R(c), 2, h - 2, col), box(hx, hx + 1, R(c) - 1, R(c), h - 2, h - 2, col));
  ops.push(paint(0, t.W, 0, t.W, R(h / 2), R(h / 2), pick(t, 2, "red")));
  return { ops, summary: "A big mug with a handle, a coloured band and a hot drink inside." };
};

const iceCream: Builder = (t) => {
  const a = pick(t, 0, "bright pink"), b = pick(t, 1, "white");
  const c = mid(t), k = t.k, H = t.H - 1;
  const coneTop = R(H * 0.55);
  const ops: Op[] = [cyl(c, c, 2.6 * k, 0, 0, "dark gray"), cone(c, c, 0.6, 2.4 * k, 1, coneTop, "dark orange")];
  for (let z = 2; z < coneTop; z += 2) ops.push(paint(0, t.W, 0, t.W, z, z, "orange"));
  ops.push(ell(c, c, coneTop + 2 * k, 2.9 * k, 2.9 * k, 2.2 * k, a), ell(c, c, coneTop + 4.6 * k, 2.2 * k, 2.2 * k, 1.8 * k, b));
  ops.push(box(R(c) - 1, R(c) - 1, R(c) - 1, R(c) - 1, Math.min(H, R(coneTop + 6.2 * k)), Math.min(H, R(coneTop + 6.2 * k)), "red"));
  ops.push(smooth([a, b], coneTop + 1));
  return { ops, summary: "A waffle cone with two scoops of ice cream and a cherry on top." };
};

const burger: Builder = (t) => {
  const c = mid(t), r = t.W / 2 - 1.5, k = Math.min(1.5, t.k);
  // the top bun first, cut flat, then the fillings and the bottom bun under it
  const ops: Op[] = [ell(c, c, R(k) + 5, r, r, 3 * k, "dark orange"), remove(0, t.W, 0, t.W, 0, R(k) + 4), smooth(["dark orange"], R(k) + 6)];
  ops.push(cyl(c, c, r - 0.5, 0, R(k), "dark orange"), cyl(c, c, r, R(k) + 1, R(k) + 1, "dark brown"), cyl(c, c, r + 0.3, R(k) + 2, R(k) + 2, "yellow"), cyl(c, c, r, R(k) + 3, R(k) + 3, "red"), cyl(c, c, r + 0.4, R(k) + 4, R(k) + 4, "bright green"), hollowOp(2, 1));
  for (let a = 0; a < 5; a++) ops.push(paint(R(c + Math.cos(a * 1.3) * r * 0.5), R(c + Math.cos(a * 1.3) * r * 0.5), R(c + Math.sin(a * 1.3) * r * 0.5), R(c + Math.sin(a * 1.3) * r * 0.5), R(k) + 6, R(k) + 9, "tan"));
  return { ops, summary: "A giant burger: bun, patty, cheese, tomato, lettuce and a sesame-topped bun." };
};

const chair: Builder = (t) => {
  const col = pick(t, 0, "reddish brown"), seat = pick(t, 1, col);
  const w = Math.max(4, R(5 * t.k)), x0 = R(mid(t) - w / 2), y0 = x0, h = Math.max(3, R(3 * t.k));
  const ops: Op[] = [];
  for (const [x, y] of [[x0, y0], [x0 + w - 2, y0], [x0, y0 + w - 2], [x0 + w - 2, y0 + w - 2]]) ops.push(box(x, x + 1, y, y + 1, 0, h - 2, col));
  ops.push(box(x0, x0 + w - 1, y0, y0 + w - 1, h - 1, h, seat));
  const bt = h + R(4 * t.k);
  ops.push(box(x0, x0 + 1, y0, y0 + 1, h + 1, bt, col), box(x0 + w - 2, x0 + w - 1, y0, y0 + 1, h + 1, bt, col), box(x0, x0 + w - 1, y0, y0 + 1, bt - 1, bt, col));
  return { ops, summary: "A wooden chair with four legs, a thick seat and an open back." };
};

const sofa: Builder = (t) => {
  const col = pick(t, 0, "dark azure");
  const L = R(10 * t.k), D = R(4 * t.k), x0 = R(mid(t) - L / 2), y0 = R(mid(t) - D / 2);
  const ops: Op[] = [box(x0, x0 + L - 1, y0, y0 + D - 1, 0, 0, "dark brown"), box(x0, x0 + L - 1, y0, y0 + D - 1, 1, 2, col), box(x0, x0 + L - 1, y0, y0, 3, R(3 + 2 * t.k), col)];
  ops.push(box(x0, x0, y0, y0 + D - 1, 3, 4, col), box(x0 + L - 1, x0 + L - 1, y0, y0 + D - 1, 3, 4, col));
  ops.push(box(x0 + 1, x0 + 2, y0 + 1, y0 + 1, 3, 4, pick(t, 1, "yellow")), box(x0 + L - 3, x0 + L - 2, y0 + 1, y0 + 1, 3, 4, pick(t, 1, "yellow")));
  ops.push(paint(x0 + 1, x0 + L - 2, y0 + 1, y0 + D - 1, 2, 2, col));
  return { ops, summary: "A comfy sofa with armrests, a tall back and two cushions." };
};

const bed: Builder = (t) => {
  const col = pick(t, 0, "medium blue");
  const L = R(10 * t.k), D = R(6 * t.k), x0 = R(mid(t) - L / 2), y0 = R(mid(t) - D / 2);
  const ops: Op[] = [box(x0, x0 + L - 1, y0, y0 + D - 1, 0, 1, "reddish brown"), box(x0 + 1, x0 + L - 1, y0, y0 + D - 1, 2, 2, col), box(x0 + 1, x0 + 2, y0 + 1, y0 + D - 2, 3, 3, "white")];
  ops.push(box(x0, x0, y0, y0 + D - 1, 2, R(4 + 2 * t.k), "reddish brown"), box(x0 + L - 1, x0 + L - 1, y0, y0 + D - 1, 2, 3, "reddish brown"));
  return { ops, summary: "A bed with a tall headboard, a pillow and a blanket." };
};

const lamp: Builder = (t) => {
  const shade = pick(t, 0, "yellow");
  const c = mid(t), H = t.H - 1;
  const ops: Op[] = [cyl(c, c, 2.2 * t.k, 0, 1, "dark gray"), box(R(c) - 1, R(c), R(c) - 1, R(c), 2, R(H * 0.62), "dark gray")];
  ops.push(cyl(c, c, 1.2, R(H * 0.62) + 1, R(H * 0.62) + 1, "trans yellow"));
  const s0 = R(H * 0.62) + 2;
  for (let z = s0; z <= H; z++) ops.push(cyl(c, c, Math.min(3 * t.k, 1.5 + (z - s0) * 0.9), z, z, shade));
  ops.push(hollowOp(1, s0 + 2));
  return { ops, summary: "A floor lamp with a round base, a tall stem, a glowing bulb and a flared shade." };
};

const tv: Builder = (t) => {
  const f = t.k >= 1.8 ? 2 : 1;
  const pic = scalePic([
    "kkkkkkkkkk",
    "kssssssssk",
    "kssbssssk.",
    "ksbbbsssk.",
    "kssssssssk",
    "kkkkkkkkkk",
    "....kk....",
    "..kkkkkk..",
  ].map((r) => r.padEnd(10, "k").slice(0, 10)), f);
  return { ops: [picture(R(mid(t) - 5 * f), R(mid(t)) - f, 0, pic, { k: "black", s: "dark azure", b: "white" }, 2 * f)], summary: "A flat-screen TV on a stand, showing a picture." };
};

const trophy: Builder = (t) => {
  const col = pick(t, 0, "yellow");
  const c = mid(t), k = t.k, H = t.H - 1;
  const ops: Op[] = [box(R(c - 2.5 * k), R(c + 2.5 * k) - 1, R(c - 2.5 * k), R(c + 2.5 * k) - 1, 0, 1, "black"), cyl(c, c, 0.9, 2, R(H * 0.4), col)];
  ops.push(cone(c, c, 1.2, 3 * k, R(H * 0.4) + 1, R(H * 0.85), col));
  const hz = R(H * 0.6);
  ops.push(box(R(c + 3 * k) - 1, R(c + 3 * k), R(c) - 1, R(c) - 1, hz, R(H * 0.82), col), box(R(c - 3 * k) - 1, R(c - 3 * k), R(c) - 1, R(c) - 1, hz, R(H * 0.82), col));
  ops.push(paint(0, t.W, 0, t.W, 1, 1, "pearl gold"));
  return { ops, summary: "A winner's trophy cup with two handles on a black plinth." };
};

const crown: Builder = (t) => {
  const col = pick(t, 0, "yellow");
  const c = mid(t), r = t.W / 2 - 2;
  const ring = (z0: number, z1: number, colr: C): Op[] => {
    const out: Op[] = [];
    for (let z = z0; z <= z1; z++) {
      const rows: string[] = [];
      for (let y = 0; y < t.W; y++) {
        let row = "";
        for (let x = 0; x < t.W; x++) {
          const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
          row += d <= r + 0.5 && d >= r - 1.6 ? "g" : ".";
        }
        rows.push(row);
      }
      out.push({ op: "voxels", x: 0, y: 0, z, layers: [rows], key: { g: colr } } as Op);
    }
    return out;
  };
  const ops: Op[] = ring(0, 3, col);
  ops.push(paint(0, t.W, 0, t.W, 1, 1, "dark red"));
  const n = t.k > 1.5 ? 8 : 6;
  for (let a = 0; a < n; a++) {
    const x = R(c + Math.cos((a * 2 * Math.PI) / n) * (r - 0.6) - 1), y = R(c + Math.sin((a * 2 * Math.PI) / n) * (r - 0.6) - 1);
    ops.push(box(x, x + 1, y, y + 1, 4, R(4 + t.k), col), box(x, x, y, y, R(5 + t.k), R(5 + t.k), a % 2 ? "trans red" : "trans dark blue"));
  }
  return { ops, summary: "A golden crown with a red velvet band, points and jewels." };
};

const sword: Builder = (t) => {
  const f = t.k >= 1.8 ? 2 : 1;
  const H = Math.min(t.H - 2, 11);
  const rows = ["..b..", ...Array.from({ length: H - 5 }, () => ".bbb."), "ggggg", "..h..", "..h..", "..g.."];
  const pic = scalePic(rows, f);
  return { ops: [box(R(mid(t)) - 3 * f, R(mid(t)) + 2 * f, R(mid(t)) - 2, R(mid(t)) + 1, 0, 0, "dark gray"), picture(R(mid(t) - 2.5 * f), R(mid(t)) - 1, 1, pic.slice(0, 22), { b: "flat silver", g: "pearl gold", h: "reddish brown" }, 2)], summary: "A knight's sword standing on a display base, with a silver blade and a golden guard." };
};

const chest: Builder = (t) => {
  const wood = pick(t, 0, "reddish brown");
  const L = R(8 * t.k), D = R(5 * t.k), x0 = R(mid(t) - L / 2), y0 = R(mid(t) - D / 2), h = R(3 * t.k);
  const ops: Op[] = [box(x0, x0 + L - 1, y0, y0 + D - 1, 0, h, wood), hcyl("x", y0 + D / 2, h + 0.5, D / 2, x0, x0 + L - 1, wood), remove(0, t.W, 0, t.W, 0, h)];
  ops.push(box(x0, x0 + L - 1, y0, y0 + D - 1, 0, h, wood));
  for (const x of [x0, x0 + L - 1]) ops.push(paint(x, x, y0, y0 + D - 1, 0, t.H, "pearl gold"));
  ops.push(paint(R(x0 + L / 2) - 1, R(x0 + L / 2), y0 + D - 1, y0 + D - 1, h - 1, h, "pearl gold"));
  return { ops, summary: "A treasure chest with a round lid and gold bands." };
};

const gift: Builder = (t) => {
  const a = pick(t, 0, "red"), b = pick(t, 1, "yellow");
  const s = R(7 * t.k), x0 = R(mid(t) - s / 2);
  const c = R(x0 + s / 2) - 1;
  return {
    ops: [
      box(x0, x0 + s - 1, x0, x0 + s - 1, 0, s - 2, a), paint(c, c + 1, 0, t.W, 0, s, b), paint(0, t.W, c, c + 1, 0, s, b),
      box(c - 2, c - 1, c, c + 1, s - 1, s, b), box(c + 2, c + 3, c, c + 1, s - 1, s, b), box(c, c + 1, c, c + 1, s - 1, s - 1, b),
    ],
    summary: "A wrapped present with a ribbon round it and a bow on top.",
  };
};

const flowerPot: Builder = (t) => {
  const petals = pick(t, 0, "red");
  const c = mid(t), k = t.k, H = t.H - 1;
  const ops: Op[] = [cone(c, c, 2.2 * k, 3 * k, 0, R(3 * k), "dark orange"), cyl(c, c, 2.8 * k - 0.5, R(3 * k), R(3 * k), "dark brown")];
  const stems = [[0, 0, H - 2], [-2.2, 1, H - 5], [2.2, -1, H - 7]];
  for (const [dx, dy, top] of stems) {
    const x = R(c + dx * Math.min(1, k * 0.7)) - 1, y = R(c + dy * Math.min(1, k * 0.7)) - 1;
    ops.push(box(x, x, y, y, R(3 * k) + 1, top - 1, "green"));
    ops.push(box(x - 1, x + 1, y - 1, y + 1, top, top + 1, petals), box(x, x, y, y, top + 1, top + 1, "yellow"));
    ops.push(box(x + 1, x + 2, y, y, R(top * 0.55), R(top * 0.55), "bright green"));
  }
  return { ops, summary: "A clay flower pot with three flowers on green stems." };
};

const cactus: Builder = (t) => {
  const c = mid(t), H = t.H - 1, k = t.k;
  const ops: Op[] = [cone(c, c, 2.4 * k, 3 * k, 0, R(2.5 * k), "dark orange"), cyl(c, c, 1.3 * k, R(2.5 * k) + 1, H - 1, "green")];
  const az = R(H * 0.45);
  ops.push(box(R(c + 1.3 * k), R(c + 3 * k), R(c) - 1, R(c), az, az, "green"), box(R(c + 3 * k) - 1, R(c + 3 * k), R(c) - 1, R(c), az, R(H * 0.75), "green"));
  ops.push(box(R(c - 3 * k), R(c - 1.3 * k), R(c) - 1, R(c), az + 2, az + 2, "green"), box(R(c - 3 * k), R(c - 3 * k) + 1, R(c) - 1, R(c), az + 2, R(H * 0.65), "green"));
  ops.push(box(R(c) - 1, R(c), R(c) - 1, R(c), H, H, "bright pink"));
  return { ops, summary: "A desert cactus with two arms and a pink flower, in a clay pot." };
};

const pumpkin: Builder = (t) => {
  const c = mid(t), r = t.W / 2 - 1.5;
  const ops: Op[] = [ell(c, c, r / 1.6, r, r, r / 1.5, "orange"), remove(0, t.W, 0, t.W, -3, -1), hollowOp(2, 1), smooth(["orange"], 1), box(R(c) - 1, R(c), R(c) - 1, R(c), R((r / 1.6) * 2), R((r / 1.6) * 2) + 1, "green")];
  const fz = R(r / 1.6);
  const fy = t.W - 1;
  ops.push(paint(R(c - r / 2), R(c - r / 2) + 1, R(c + r * 0.6), fy, fz + 1, fz + 1, "trans yellow"), paint(R(c + r / 2) - 1, R(c + r / 2), R(c + r * 0.6), fy, fz + 1, fz + 1, "trans yellow"));
  ops.push(paint(R(c - r / 2), R(c + r / 2), R(c + r * 0.6), fy, fz - 1, fz - 1, "trans yellow"));
  return { ops, summary: "A carved pumpkin with a glowing face and a green stalk." };
};

const star: Builder = (t) => {
  const col = pick(t, 0, "yellow");
  const f = t.k >= 1.8 ? 2 : 1;
  const pic = scalePic([
    "....s....",
    "...sss...",
    "sssssssss",
    ".sssssss.",
    "..sssss..",
    ".sss.sss.",
    ".ss...ss.",
    "..b...b..",
    "bbbbbbbbb",
  ], f);
  return { ops: [picture(R(mid(t) - 4.5 * f), R(mid(t)) - 1, 0, pic, { s: col, b: "dark blue" }, 2)], summary: "A five-pointed star standing on a base." };
};

const globe: Builder = (t) => {
  const c = mid(t), r = t.W / 2 - 2.5;
  const ops: Op[] = [cyl(c, c, 2 * t.k, 0, 0, "dark brown"), box(R(c) - 1, R(c), R(c) - 1, R(c), 1, 2, "dark brown"), ell(c, c, 3 + r / 1.2, r, r, r / 1.2, "medium blue")];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.9, z = R(3 + r / 1.2 + Math.sin(i * 1.7) * r * 0.6);
    ops.push(paint(R(c + Math.cos(a) * r * 0.8) - 1, R(c + Math.cos(a) * r * 0.8) + 1, R(c + Math.sin(a) * r * 0.8) - 1, R(c + Math.sin(a) * r * 0.8) + 1, z - 1, z + 1, "bright green"));
  }
  ops.push(hollowOp(2, 3), smooth(["medium blue", "bright green"], R(3 + r / 1.2)));
  return { ops, summary: "A world globe with green continents and blue oceans on a wooden stand." };
};

const xmasTree: Builder = (t) => {
  const c = mid(t), H = t.H - 1, r = t.W / 2 - 1.5;
  const ops: Op[] = [cyl(c, c, 1.6, 0, 2, "reddish brown")];
  // layered branches: the radius shrinks steadily and juts out a little at the start of each tier
  for (let z = 3; z < H; z++) {
    const f = (z - 3) / (H - 3);
    const tier = ((z - 3) % 3) / 3;
    ops.push(cyl(c, c, Math.max(0.8, r * (1 - f) * (1 - 0.12 * tier)), z, z, "green"));
  }
  const cols = ["red", "yellow", "medium azure", "bright pink"];
  for (let i = 0; i < 14; i++) {
    const z = R(4 + ((i * 7) % (H - 6))), rr = Math.max(0, r * (1 - (z - 3) / (H - 3)) - 0.8), a = i * 2.4;
    ops.push(paint(R(c + Math.cos(a) * rr - 0.5), R(c + Math.cos(a) * rr - 0.5), R(c + Math.sin(a) * rr - 0.5), R(c + Math.sin(a) * rr - 0.5), z, z, cols[i % 4]));
  }
  ops.push(box(R(c) - 1, R(c), R(c) - 1, R(c), H, H, "trans yellow"));
  return { ops, baseplate: { size: t.W >= 24 ? 32 : 16, color: "white" }, summary: "A Christmas tree with ornaments and a glowing star on top, on a snowy base." };
};

const clock: Builder = (t) => {
  const col = pick(t, 0, "red");
  const c = mid(t), r = t.W / 2 - 2;
  const rows: string[] = [];
  for (let z = 0; z < 2 * r; z++) {
    let row = "";
    for (let x = 0; x < t.W; x++) {
      const d = Math.hypot(x + 0.5 - c, z + 0.5 - r);
      row += d <= r ? (d > r - 1.2 ? "r" : "w") : ".";
    }
    rows.push(row);
  }
  const H = rows.length;
  const pic = rows.reverse();
  const hand = (zz: number, xx: number) => { const rr = pic[zz].split(""); rr[xx] = "k"; pic[zz] = rr.join(""); };
  for (let i = 0; i < R(r * 0.7); i++) hand(R(H / 2) - i, R(c) - 1);
  for (let i = 0; i < R(r * 0.5); i++) hand(R(H / 2), R(c) - 1 + i);
  return { ops: [box(R(c) - 3, R(c) + 2, R(c) - 2, R(c) + 1, 0, 0, "black"), picture(0, R(c) - 1, 1, pic.slice(0, Math.min(22, t.H - 2)), { r: col, w: "white", k: "black" }, 2)], summary: "A round wall clock with a coloured rim and hands, on a stand." };
};

const statue: Builder = (t) => {
  // a monument: stepped plinth with a hero figure and a nameplate
  const stone = pick(t, 0, "light gray");
  const c = mid(t), s = R(6 * t.k);
  const ops: Op[] = [box(R(c - s / 2), R(c + s / 2) - 1, R(c - s / 2), R(c + s / 2) - 1, 0, 0, "dark gray"), box(R(c - s / 2) + 1, R(c + s / 2) - 2, R(c - s / 2) + 1, R(c + s / 2) - 2, 1, R(3 * t.k), stone)];
  ops.push(paint(R(c) - 1, R(c), R(c + s / 2) - 2, R(c + s / 2) - 2, 2, 2, "pearl gold"));
  ops.push({ op: "figure", x: R(c) - 1, y: R(c) - 1, facing: "+y", fig: { torso: "sand green", legs: "sand green", skin: "sand green", hat: "crown", hatColor: "sand green", hold: "torch", holdColor: "sand green", cape: "sand green" } } as Op);
  return { ops, summary: "A monument: a stone plinth with a nameplate and a statue on top." };
};

// ------------------------------------------------------------------------------------------
// named buildings and the honest fallback
// ------------------------------------------------------------------------------------------

const PLACE_STYLE: Record<string, { wall: C; roof: C; trim?: C; floors: 1 | 2 | 3 }> = {
  hotel: { wall: "white", roof: "dark blue", floors: 2 }, museum: { wall: "light gray", roof: "dark gray", floors: 2 },
  hospital: { wall: "white", roof: "red", floors: 2 }, library: { wall: "dark tan", roof: "dark red", floors: 2 },
  restaurant: { wall: "dark red", roof: "black", floors: 1 }, bakery: { wall: "light nougat", roof: "dark orange", floors: 1 },
  bank: { wall: "light gray", roof: "dark gray", floors: 2 }, cinema: { wall: "dark purple", roof: "black", floors: 1 },
  shop: { wall: "medium azure", roof: "white", floors: 1 },
  school: { wall: "dark orange", roof: "dark gray", floors: 2 }, cafe: { wall: "sand green", roof: "white", floors: 1 },
  station: { wall: "reddish brown", roof: "dark green", floors: 1 }, mall: { wall: "white", roof: "medium azure", floors: 2 },
  garage: { wall: "light gray", roof: "red", floors: 1 }, gym: { wall: "black", roof: "red", floors: 1 },
  pharmacy: { wall: "white", roof: "green", floors: 1 }, pizzeria: { wall: "red", roof: "white", floors: 1 },
  barn: { wall: "red", roof: "dark gray", floors: 2 }, mansion: { wall: "white", roof: "dark blue", floors: 2 },
};
function namedBuilding(kind: string): Builder {
  return (t) => {
    const st = PLACE_STYLE[kind];
    const S = t.W >= 24 ? 32 : 16;
    const w = S >= 32 ? 16 : 10, d = S >= 32 ? 10 : 8;
    const ops: Op[] = [{ op: "building", x: R((S - w) / 2), y: 2, w, d, floors: S >= 32 ? st.floors : (Math.min(2, st.floors) as 1 | 2), wall: pick(t, 0, st.wall), roof: pick(t, 1, st.roof), door: "+y", label: kind[0].toUpperCase() + kind.slice(1) } as Op];
    ops.push({ op: "path", x0: R(S / 2) - 1, y0: 2 + d, x1: R(S / 2), y1: S - 1, color: "light gray" } as Op);
    if (S >= 32) {
      ops.push({ op: "prop", t: "round tree", x: 2, y: 22 } as Op, { op: "prop", t: "lamp", x: R(S / 2) + 3, y: 16 } as Op);
      ops.push({ op: "figure", x: R(S / 2) - 4, y: 20, facing: "-y", fig: { torso: "red", legs: "dark blue", hat: "hair", hatColor: "dark brown" } } as Op, { op: "figure", x: R(S / 2) + 5, y: 22, facing: "-y", fig: { torso: "white", legs: "black", hat: "long hair", hatColor: "yellow" } } as Op);
    }
    return { ops, baseplate: { size: S, color: "bright green" }, summary: `A ${kind} with a front door, windows on every side, a path${S >= 32 ? ", a tree, a street lamp and visitors" : ""}.` };
  };
}

/** 3x5 pixel font for the brick sign. */
const FONT: Record<string, string[]> = {
  A: ["###", "#.#", "###", "#.#", "#.#"], B: ["##.", "#.#", "##.", "#.#", "##."], C: ["###", "#..", "#..", "#..", "###"], D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"], F: ["###", "#..", "##.", "#..", "#.."], G: ["###", "#..", "#.#", "#.#", "###"], H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"], J: ["..#", "..#", "..#", "#.#", "###"], K: ["#.#", "#.#", "##.", "#.#", "#.#"], L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "###", "#.#", "#.#"], N: ["##.", "#.#", "#.#", "#.#", "#.#"], O: ["###", "#.#", "#.#", "#.#", "###"], P: ["###", "#.#", "###", "#..", "#.."],
  Q: ["###", "#.#", "#.#", "###", "..#"], R: ["##.", "#.#", "##.", "#.#", "#.#"], S: ["###", "#..", "###", "..#", "###"], T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"], V: ["#.#", "#.#", "#.#", "#.#", ".#."], W: ["#.#", "#.#", "###", "###", "#.#"], X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."], Z: ["###", "..#", ".#.", "#..", "###"], "0": ["###", "#.#", "#.#", "#.#", "###"], "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"], "3": ["###", "..#", "###", "..#", "###"], "4": ["#.#", "#.#", "###", "..#", "..#"], "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"], "7": ["###", "..#", "..#", "..#", "..#"], "8": ["###", "#.#", "###", "#.#", "###"], "9": ["###", "#.#", "###", "..#", "###"],
};

/** A word or name spelled in bricks on a standing sign (used when the free designer doesn't know the subject). */
export function signBuilder(word: string): Builder {
  return (t) => {
    const letters = word.toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();
    const maxChars = Math.floor((t.W - 2) / 4);
    const lines: string[] = [];
    for (const word of letters.split(/\s+/)) {
      // a word longer than a line carries on to the next line
      for (let i = 0; i < word.length; i += maxChars) {
        const w = word.slice(i, i + maxChars);
        const last = lines[lines.length - 1];
        if (i === 0 && last !== undefined && (last + " " + w).length <= maxChars) lines[lines.length - 1] = last + " " + w;
        else lines.push(w);
      }
    }
    const shown = lines.slice(0, Math.max(1, Math.floor((t.H - 3) / 6)));
    const width = Math.max(...shown.map((l) => l.length)) * 4 + 1;
    const height = shown.length * 6 + 1;
    const rows: string[] = [];
    for (let i = 0; i < height; i++) rows.push("b".repeat(width));
    shown.forEach((line, li) => {
      [...line].forEach((ch, ci) => {
        const g = FONT[ch];
        if (!g) return;
        g.forEach((gr, gy) => {
          const ry = li * 6 + 1 + gy;
          const chars = rows[ry].split("");
          [...gr].forEach((p, gx) => { if (p === "#") chars[ci * 4 + 1 + gx] = "l"; });
          rows[ry] = chars.join("");
        });
      });
    });
    const x0 = Math.max(0, R((t.W - width) / 2));
    const a = pick(t, 0, "dark blue"), l = pick(t, 1, "yellow");
    return {
      ops: [box(x0, x0 + width - 1, R(mid(t)) - 2, R(mid(t)) + 1, 0, 0, "dark gray"), box(x0 + 1, x0 + 1, R(mid(t)) - 1, R(mid(t)), 1, 1, "dark gray"), box(x0 + width - 2, x0 + width - 2, R(mid(t)) - 1, R(mid(t)), 1, 1, "dark gray"), picture(x0, R(mid(t)) - 1, 2, rows, { b: a, l }, 1)],
      summary: `A brick sign that spells "${shown.join(" ")}".`,
    };
  };
}

// ------------------------------------------------------------------------------------------
// lexicon
// ------------------------------------------------------------------------------------------

const PLACE_EXTRA: Record<string, string[]> = {
  hotel: ["motel", "inn", "resort"], museum: ["gallery", "art museum"], hospital: ["clinic", "medical centre", "medical center"],
  library: ["bookshop", "bookstore"], restaurant: ["diner", "bistro", "sushi bar", "burger bar"], bakery: ["patisserie", "donut shop", "cake shop"],
  bank: ["post office"], cinema: ["movie theater", "movie theatre", "theatre", "theater"], office: ["headquarters", "hq", "startup office"],
  shop: ["toy shop", "toy store", "supermarket", "store", "boutique", "market"], school: ["university", "college", "classroom", "kindergarten"],
  cafe: ["café", "coffee shop", "tea house", "ice cream shop"], station: ["train station", "railway station", "bus station", "subway station", "metro station"],
  mall: ["shopping centre", "shopping center"], garage: ["car wash", "gas station", "petrol station", "workshop"], gym: ["fitness"],
  pharmacy: ["chemist", "drugstore"], pizzeria: ["pizza place", "pizza shop"], barn: ["stable", "farmhouse"], mansion: ["villa", "manor", "palace house"],
};

export interface Subject {
  key: string;
  title: string;
  words: string[];
  build: Builder;
}

export const SUBJECTS: Subject[] = [
  { key: "lighthouse", title: "Lighthouse", words: ["lighthouse", "light house", "beacon tower"], build: lighthouse },
  { key: "lattice tower", title: "Iron Lattice Tower", words: ["eiffel", "iron tower", "lattice tower", "radio tower", "paris tower", "tokyo tower", "transmission tower"], build: latticeTower },
  { key: "pyramid", title: "Pyramid", words: ["pyramid", "giza", "ziggurat", "egypt"], build: pyramid },
  { key: "clock tower", title: "Clock Tower", words: ["clock tower", "big ben", "elizabeth tower", "bell tower", "town hall"], build: clockTower },
  { key: "skyscraper", title: "Skyscraper", words: ["skyscraper", "empire state", "tower block", "high rise", "high-rise", "office tower", "office building", "office", "headquarters", "burj", "sky scraper", "city tower"], build: skyscraper },
  { key: "bridge", title: "Suspension Bridge", words: ["golden gate", "suspension bridge", "tower bridge", "bridge", "brooklyn bridge"], build: bridge },
  { key: "windmill", title: "Windmill", words: ["windmill", "wind mill", "dutch mill"], build: windmill },
  { key: "temple", title: "Classical Temple", words: ["parthenon", "greek temple", "roman temple", "acropolis", "temple", "courthouse", "pantheon"], build: temple },
  { key: "pagoda", title: "Pagoda", words: ["pagoda", "japanese temple", "chinese temple", "shrine", "dojo"], build: pagoda },
  { key: "igloo", title: "Igloo", words: ["igloo", "snow house", "ice house"], build: igloo },
  { key: "leaning tower", title: "Leaning Tower", words: ["leaning tower", "pisa"], build: leaningTower },
  { key: "dome palace", title: "Domed Palace", words: ["taj mahal", "mosque", "domed palace", "dome", "capitol", "observatory", "sultan"], build: domePalace },
  { key: "church", title: "Church", words: ["cathedral", "church", "chapel", "abbey", "notre dame", "basilica"], build: church },
  { key: "colosseum", title: "Ancient Arena", words: ["colosseum", "coliseum", "amphitheatre", "amphitheater", "gladiator arena", "roman arena"], build: colosseum },
  { key: "arch", title: "Triumphal Arch", words: ["arc de triomphe", "triumphal arch", "arch", "gateway", "city gate"], build: arch },
  { key: "volcano", title: "Volcano", words: ["volcano", "lava mountain", "erupting"], build: volcano },
  { key: "treehouse", title: "Treehouse", words: ["treehouse", "tree house", "tree fort"], build: treehouse },
  { key: "statue", title: "Monument", words: ["statue", "monument", "memorial", "sculpture", "liberty"], build: statue },
  { key: "train", title: "Steam Train", words: ["steam train", "locomotive", "train", "railway engine", "steam engine", "tram"], build: train },
  { key: "submarine", title: "Submarine", words: ["submarine", "sub ", "u-boat", "bathyscaphe"], build: submarine },
  { key: "ufo", title: "Flying Saucer", words: ["ufo", "flying saucer", "alien ship", "spaceship", "spacecraft", "space ship", "starship"], build: ufo },
  { key: "balloon", title: "Hot Air Balloon", words: ["hot air balloon", "hot-air balloon", "air balloon", "balloon", "blimp", "zeppelin"], build: balloon },
  { key: "motorbike", title: "Motorbike", words: ["motorbike", "motorcycle", "motor bike", "scooter", "moped", "dirt bike", "chopper bike", "harley", "ducati", "vespa"], build: motorbike },
  { key: "penguin", title: "Penguin", words: ["penguin"], build: penguin },
  { key: "bird", title: "Bird", words: ["parrot", "macaw", "eagle", "hawk", "falcon", "owl", "bird", "robin", "crow", "raven", "toucan", "budgie", "cockatoo", "pigeon", "seagull", "flamingo", "peacock", "phoenix"], build: bird },
  { key: "fish", title: "Sea Creature", words: ["shark", "whale", "dolphin", "orca", "goldfish", "fish", "tuna", "salmon", "swordfish", "narwhal", "clownfish"], build: fish },
  { key: "turtle", title: "Turtle", words: ["turtle", "tortoise", "terrapin"], build: turtle },
  { key: "snake", title: "Snake", words: ["snake", "cobra", "python", "serpent", "viper", "anaconda"], build: snake },
  { key: "butterfly", title: "Butterfly", words: ["butterfly", "moth", "dragonfly", "fairy wings"], build: butterfly },
  { key: "frog", title: "Frog", words: ["frog", "toad"], build: frog },
  { key: "octopus", title: "Octopus", words: ["octopus", "squid", "kraken"], build: octopus },
  { key: "guitar", title: "Guitar", words: ["guitar", "bass guitar", "ukulele", "violin", "cello", "banjo"], build: guitar },
  { key: "piano", title: "Piano", words: ["piano", "keyboard instrument", "organ"], build: piano },
  { key: "cake", title: "Birthday Cake", words: ["birthday cake", "wedding cake", "cake", "cupcake"], build: cake },
  { key: "mug", title: "Mug", words: ["mug", "coffee cup", "cup of coffee", "coffee", "tea cup", "teacup", "cup of tea", "latte", "cup"], build: mug },
  { key: "ice cream", title: "Ice Cream", words: ["ice cream cone", "ice cream", "ice-cream", "gelato", "sundae"], build: iceCream },
  { key: "burger", title: "Burger", words: ["hamburger", "cheeseburger", "burger", "sandwich"], build: burger },
  { key: "chair", title: "Chair", words: ["chair", "stool", "throne"], build: chair },
  { key: "sofa", title: "Sofa", words: ["sofa", "couch", "armchair", "settee"], build: sofa },
  { key: "bed", title: "Bed", words: ["bed", "bunk"], build: bed },
  { key: "lamp", title: "Lamp", words: ["floor lamp", "lamp", "lantern lamp"], build: lamp },
  { key: "tv", title: "TV", words: ["television", "tv", "monitor", "computer screen", "screen"], build: tv },
  { key: "trophy", title: "Trophy", words: ["trophy", "world cup", "champions cup", "cup final", "award", "medal"], build: trophy },
  { key: "crown", title: "Crown", words: ["crown", "tiara"], build: crown },
  { key: "sword", title: "Sword", words: ["sword", "excalibur", "blade", "katana", "dagger"], build: sword },
  { key: "chest", title: "Treasure Chest", words: ["treasure chest", "chest", "trunk"], build: chest },
  { key: "gift", title: "Present", words: ["present", "gift", "parcel"], build: gift },
  { key: "flower pot", title: "Flower Pot", words: ["flower pot", "flowerpot", "flowers", "flower", "rose", "tulip", "sunflower", "bouquet", "plant pot", "houseplant", "orchid"], build: flowerPot },
  { key: "cactus", title: "Cactus", words: ["cactus", "cacti", "succulent"], build: cactus },
  { key: "pumpkin", title: "Pumpkin", words: ["pumpkin", "jack-o-lantern", "jack o lantern", "halloween"], build: pumpkin },
  { key: "star", title: "Star", words: ["star"], build: star },
  { key: "globe", title: "Globe", words: ["globe", "planet earth", "the earth", "world map", "planet"], build: globe },
  { key: "christmas tree", title: "Christmas Tree", words: ["christmas tree", "xmas tree", "christmas"], build: xmasTree },
  { key: "clock", title: "Clock", words: ["wall clock", "clock", "alarm clock", "watch"], build: clock },
  ...Object.keys(PLACE_STYLE).map((k) => ({ key: k, title: k[0].toUpperCase() + k.slice(1), words: [k, ...(PLACE_EXTRA[k] ?? [])], build: namedBuilding(k) })),
];


const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The subject the prompt names first (longer names win over shorter ones inside them). */
export function findSubject(prompt: string): Subject | null {
  return matchSubject(prompt)?.s ?? null;
}
/** Where the subject word starts in the prompt (Infinity when there is none). */
export function subjectAt(prompt: string): number {
  return matchSubject(prompt)?.at ?? Infinity;
}
function matchSubject(prompt: string): { s: Subject; at: number; len: number } | null {
  const p = ` ${prompt.toLowerCase()} `;
  let best: { s: Subject; at: number; len: number } | null = null;
  for (const s of SUBJECTS)
    for (const w of s.words) {
      const m = new RegExp(`(^|[^a-z])${esc(w.trim())}(s|es)?([^a-z]|$)`).exec(p);
      if (!m) continue;
      const at = m.index, len = w.length;
      if (!best || at < best.at || (at === best.at && len > best.len)) best = { s, at, len };
    }
  return best;
}

const SCALE: Record<Tier, number> = { small: 1, medium: 1.4, large: 1.9 };

/** Builds the named subject for the tier, or null when the prompt names no known subject. */
export function subjectBlueprint(prompt: string, tier: Tier, colors: string[], title: string): Blueprint | null {
  const s = findSubject(prompt);
  if (!s) return null;
  return runBuilder(s.build, tier, colors, title || s.title);
}

export function runBuilder(build: Builder, tier: Tier, colors: string[], title: string): Blueprint {
  const lim = TIERS[tier];
  let bp: Blueprint | null = null;
  // build at full size; if it needs more pieces than the kit allows, build it a little smaller
  for (let f = 1; f >= 0.55; f -= 0.075) {
    const W = Math.max(12, Math.round(lim.maxX * f)), H = Math.max(8, Math.round(lim.maxZ * f));
    const out = build({ W, H, k: Math.max(1, SCALE[tier] * f), c: colors, tier: f < 1 && tier === "large" && W < 24 ? "medium" : tier });
    bp = { title: title.slice(0, 60), summary: out.summary, baseplate: out.baseplate ? { ...out.baseplate, size: lim.maxX >= 24 && W > 16 ? 32 : 16 } : null, ops: out.ops.slice(0, 400) };
    if (estimatePieces(bp, tier) <= lim.maxPieces) break;
  }
  return bp!;
}

/** Quick piece count: one assembly pass without the restarts the real build does. */
function estimatePieces(bp: Blueprint, tier: Tier): number {
  const d = applyBlueprint(bp, tier);
  // the real build merges better than one pass, so this runs about 15% high
  return Math.round(assemble(d).elements.length * 1.03) + d.extras.length * 4;
}

/** The subject word for the sign fallback: the prompt without filler words. */
export function subjectWords(prompt: string): string {
  const stop = new Set(["a", "an", "the", "make", "build", "design", "create", "me", "of", "with", "and", "please", "my", "big", "small", "little", "giant", "huge", "lego", "brick", "model", "kit", "set", "i", "want", "would", "like", "to", "in", "on", "for", "it", "that", "is", "very", "cool", "nice"]);
  return prompt.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !stop.has(w)).slice(0, 3).join(" ") || "Wishbrick";
}

// ------------------------------------------------------------------------------------------
// licensed names: the free designer never puts them on a kit
// ------------------------------------------------------------------------------------------

/** Brands, franchises, characters and clubs we can't name or imitate without a licence (lower case). */
export const LICENSED = [
  "lego", "duplo", "ninjago", "bionicle", "minifigure", "mini figure", "minifig",
  "disney", "pixar", "mickey", "minnie", "frozen", "elsa", "moana", "toy story", "buzz lightyear", "woody",
  "marvel", "avengers", "spiderman", "spider-man", "iron man", "ironman", "hulk", "thor", "captain america", "black panther", "deadpool", "x-men", "wolverine",
  "dc comics", "batman", "superman", "wonder woman", "joker", "the flash", "aquaman",
  "star wars", "jedi", "sith", "darth vader", "yoda", "grogu", "mandalorian", "stormtrooper", "millennium falcon", "x-wing", "death star",
  "harry potter", "hogwarts", "pokemon", "pokémon", "pikachu", "mario", "luigi", "zelda", "sonic", "minecraft", "creeper", "fortnite", "roblox", "among us",
  "fifa", "ea sports", "nba", "nfl", "uefa", "premier league", "real madrid", "barcelona", "barca", "manchester united", "man united", "liverpool", "chelsea", "arsenal", "juventus", "bayern", "psg", "maccabi", "hapoel", "beitar",
  "messi", "ronaldo", "mbappe", "neymar",
  "barbie", "hello kitty", "paw patrol", "peppa pig", "bluey", "spongebob", "simpsons", "shrek", "minions", "transformers", "optimus prime", "hot wheels", "nerf",
  "ferrari", "lamborghini", "porsche", "bugatti", "mclaren", "bmw", "mercedes", "audi", "tesla", "ford mustang", "jeep wrangler", "harley", "ducati", "vespa",
  "coca-cola", "coca cola", "mcdonald", "nike", "adidas", "apple", "iphone", "playstation", "xbox", "nintendo",
  "winnie the pooh", "tigger", "peter pan", "tinker bell", "tarzan", "zorro", "james bond", "007", "indiana jones", "jurassic park", "ghostbusters",
];

/** The licensed names a prompt mentions (so titles can leave them out and the page can say why). */
export function licensedIn(text: string): string[] {
  const p = ` ${text.toLowerCase()} `;
  return LICENSED.filter((w) => new RegExp(`(^|[^a-z])${esc(w)}([^a-z]|$)`).test(p));
}

/** Removes licensed names from a title. */
export function cleanTitle(title: string): string {
  let t = title;
  for (const w of licensedIn(title)) t = t.replace(new RegExp(esc(w), "ig"), "").replace(/\s{2,}/g, " ");
  t = t.replace(/^[\s,'-]+|[\s,'-]+$/g, "").replace(/\s+'s\b/g, "");
  return t || "Your build";
}

export type { Fig };
