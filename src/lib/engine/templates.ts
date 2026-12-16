/**
 * Template planner: turns a prompt into a blueprint without any AI call.
 * Used when no Anthropic key is set, when the AI planner fails, and for the free demo.
 * It knows a handful of object families and picks colours from the prompt.
 */
import { composeBlueprint, firstThingAt, namesPlace } from "./composer";
import { COLOR_NAMES } from "./catalog";
import type { Blueprint, Op, Tier } from "./blueprint";
import { sceneBlueprint, sceneWords } from "./scene-templates";
import { cleanTitle, findSubject, licensedIn, runBuilder, signBuilder, subjectAt, subjectBlueprint, subjectWords } from "./subjects";

type Gen = (s: (v: number) => number, c: Palette) => { ops: Op[]; baseplate?: Blueprint["baseplate"] };
interface Palette {
  main: string;
  second: string;
  hasMain: boolean;
}

const SCALE: Record<Tier, number> = { small: 1, medium: 1.35, large: 1.8 };

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string): Op => ({ op: "box", x0, x1, y0, y1, z0, z1, color });

// ---------- the three proof models, ported exactly ----------

const car: Gen = (s, c) => {
  const main = c.hasMain ? c.main : "red";
  const ops: Op[] = [];
  for (const wx of [2, 11]) for (const wy of [0, 6]) ops.push(box(s(wx), s(wx + 2), s(wy), s(wy + 1), 0, 1, "black"));
  ops.push(box(s(1), s(14), s(2), s(5), 1, 1, "dark gray"));
  ops.push(box(0, s(15), 0, s(7), 2, 2, main));
  for (const y of [1, 6]) {
    ops.push(box(s(15), s(15), s(y), s(y), 2, 2, "white"));
    ops.push(box(0, 0, s(y), s(y), 2, 2, "dark red"));
  }
  ops.push(box(0, s(11), 0, s(7), 3, 3, main));
  ops.push({ op: "curve", x: s(12), y: 0, z: 3, width: s(8), dir: "+x", length: 4, color: main });
  ops.push(box(0, 1, 0, s(7), 4, 4, "black"));
  ops.push({ op: "slope", x: s(3), y: 1, z: 4, width: s(6), dir: "-x", color: main });
  ops.push(box(s(5), s(8), 1, s(6), 4, 4, "trans light blue"));
  ops.push(box(s(6), s(7), 2, s(5), 4, 4, "black"));
  ops.push({ op: "slope", x: s(9), y: 1, z: 4, width: s(6), dir: "+x", color: "trans light blue" });
  ops.push(box(s(4), s(9), 1, s(6), 5, 5, main));
  ops.push({ op: "curve", x: s(8), y: 1, z: 5, width: s(6), dir: "+x", length: 2, color: main });
  ops.push({ op: "slope", x: s(4), y: 1, z: 5, width: s(6), dir: "-x", color: main });
  return { ops };
};

const duck: Gen = (s, c) => {
  const body = c.hasMain ? c.main : "yellow";
  const beak = c.hasMain && c.second !== body ? c.second : "orange";
  const k = s(10) / 10;
  return {
    ops: [
      { op: "ellipsoid", cx: 7.5 * k, cy: 5.5 * k, cz: 2.0 * k, rx: 7.2 * k, ry: 5.2 * k, rz: 3.67 * k, color: body },
      { op: "remove", x0: 0, x1: 40, y0: 0, y1: 40, z0: Math.round(6 * k), z1: 40 },
      { op: "ellipsoid", cx: 11.5 * k, cy: 5.5 * k, cz: 7.0 * k, rx: 3.4 * k, ry: 3.4 * k, rz: 2.83 * k, color: body },
      box(s(1), s(3), s(4), s(6), Math.round(5 * k), Math.round(5 * k), body),
      box(s(0), s(1), s(4), s(6), Math.round(6 * k), Math.round(6 * k), body),
      box(s(13), s(16), s(4), s(6), Math.round(6 * k), Math.round(6 * k), beak),
      { op: "paint", x0: s(13), x1: s(13), y0: s(3), y1: s(3), z0: Math.round(8 * k), z1: Math.round(8 * k), color: "black" },
      { op: "paint", x0: s(13), x1: s(13), y0: s(8), y1: s(8), z0: Math.round(8 * k), z1: Math.round(8 * k), color: "black" },
      { op: "smooth", colors: [body], curved: false, minZ: 1 },
    ],
  };
};

const cottage: Gen = (_s, c) => {
  const walls = c.hasMain ? c.main : "white";
  const roof = c.hasMain && c.second !== walls ? c.second : "dark red";
  const ops: Op[] = [];
  for (let zz = 0; zz < 4; zz++) {
    ops.push(box(1, 9, 1, 1, zz, zz, walls), box(1, 9, 8, 8, zz, zz, walls), box(1, 1, 1, 8, zz, zz, walls), box(9, 9, 1, 8, zz, zz, walls));
  }
  ops.push(box(4, 5, 8, 8, 0, 2, "reddish brown"));
  for (const x0 of [2, 7]) ops.push(box(x0, x0 + 1, 8, 8, 1, 2, "trans light blue"));
  ops.push(box(9, 9, 4, 5, 1, 2, "trans light blue"));
  // chimney first so the roof slopes go around it
  ops.push(box(7, 8, 6, 7, 6, 9, "dark gray"), box(7, 8, 5, 5, 7, 7, "dark gray"));
  const chimney = (x: number, y: number, zz: number) => x >= 7 && x <= 8 && ((y >= 6 && y <= 7 && zz >= 6) || (y === 5 && zz === 7));
  for (let i = 0; i < 4; i++) {
    const zz = 4 + i;
    const fy = i, by = 8 - i;
    for (const [row, dir] of [[fy, "-y"], [by, "+y"]] as const) {
      let start = -1;
      for (let x = 0; x <= 11; x++) {
        const blocked = x === 11 || chimney(x, row, zz) || chimney(x, row + 1, zz);
        if (!blocked && start < 0) start = x;
        if (blocked && start >= 0) {
          ops.push({ op: "slope", x: start, y: row, z: zz, width: x - start, dir, color: roof });
          start = -1;
        }
      }
    }
    if (by - 1 >= fy + 2) ops.push(box(0, 10, fy + 2, by - 1, zz, zz, roof));
  }
  ops.push({ op: "ridge", x: 0, y: 4, z: 8, width: 7, axis: "y", color: roof }, { op: "ridge", x: 9, y: 4, z: 8, width: 2, axis: "y", color: roof });
  ops.push(box(12, 13, 11, 12, 0, 1, "reddish brown"));
  for (let zz = 2; zz < 8; zz++) ops.push({ op: "cylinder", cx: 13, cy: 12, r: 3.0 - (zz - 2) * 0.45, z0: zz, z1: zz, color: "green" });
  for (const [x, y, col] of [[2, 12, "red"], [4, 14, "yellow"], [8, 12, "red"], [6, 13, "yellow"], [1, 14, "yellow"]] as const) ops.push(box(x, x, y, y, 0, 0, col));
  ops.push({ op: "smooth", colors: ["green"], curved: false, minZ: 3 });
  return { ops, baseplate: { size: 16, color: "bright green" } };
};

// ---------- other families ----------

const truck: Gen = (s, c) => {
  const main = c.hasMain ? c.main : "red";
  const ops: Op[] = [];
  for (const wx of [2, 9, 14]) for (const wy of [0, 6]) ops.push(box(s(wx), s(wx + 2), s(wy), s(wy + 1), 0, 1, "black"));
  ops.push(box(s(1), s(17), s(2), s(5), 1, 1, "dark gray"));
  ops.push(box(0, s(18), 0, s(7), 2, 2, main));
  ops.push(box(s(13), s(18), 0, s(7), 3, 5, main));
  ops.push(box(s(18), s(18), s(1), s(6), 4, 4, "trans light blue"));
  ops.push({ op: "slope", x: s(17), y: 0, z: 6, width: s(8), dir: "+x", color: main });
  ops.push(box(s(13), s(16), 0, s(7), 6, 6, main));
  ops.push(box(0, s(11), 0, s(7), 3, s(5), c.second));
  ops.push(box(s(18), s(18), s(1), s(1), 2, 2, "white"), box(s(18), s(18), s(6), s(6), 2, 2, "white"));
  return { ops };
};

const rocket: Gen = (s, c) => {
  const main = c.hasMain ? c.main : "white";
  const accent = c.second !== main ? c.second : "red";
  const r = s(4) / 1;
  const cx = r + 2, cy = r + 2;
  const h = s(10);
  return {
    ops: [
      { op: "cylinder", cx, cy, r: r * 0.6, z0: 0, z1: 1, color: "dark gray" },
      { op: "cylinder", cx, cy, r, z0: 2, z1: h, color: main },
      { op: "cylinder", cx, cy, r, z0: Math.round(h * 0.45), z1: Math.round(h * 0.5), color: accent },
      { op: "cone", cx, cy, r0: r, r1: 0.6, z0: h + 1, z1: h + s(4), color: accent },
      box(0, 1, Math.floor(cy) - 1, Math.floor(cy), 0, 4, accent),
      box(Math.ceil(cx + r) - 1, Math.ceil(cx + r), Math.floor(cy) - 1, Math.floor(cy), 0, 4, accent),
      box(Math.floor(cx) - 1, Math.floor(cx), 0, 1, 0, 4, accent),
      box(Math.floor(cx) - 1, Math.floor(cx), Math.ceil(cy + r) - 1, Math.ceil(cy + r), 0, 4, accent),
      { op: "paint", x0: 0, x1: 40, y0: 0, y1: 0, z0: Math.round(h * 0.7), z1: Math.round(h * 0.75), color: "trans light blue" },
      { op: "smooth", colors: [accent], curved: false, minZ: h + 1 },
    ],
  };
};

const tree: Gen = (s, c) => {
  const leaves = c.hasMain ? c.main : "green";
  const r = s(6);
  const cx = r + 1, cy = r + 1;
  const ops: Op[] = [{ op: "cylinder", cx, cy, r: 1.1, z0: 0, z1: s(3), color: "reddish brown" }];
  const tiers = s(3);
  let z = s(3) + 1;
  for (let t = 0; t < tiers; t++) {
    const rr = r * (1 - t / (tiers + 0.5));
    ops.push({ op: "cone", cx, cy, r0: rr, r1: rr * 0.45, z0: z, z1: z + 2, color: leaves });
    z += 2;
  }
  ops.push({ op: "box", x0: Math.floor(cx), x1: Math.floor(cx), y0: Math.floor(cy), y1: Math.floor(cy), z0: z, z1: z, color: "yellow" });
  ops.push({ op: "smooth", colors: [leaves], curved: false, minZ: 2 });
  return { ops };
};

const boat: Gen = (s, c) => {
  const hull = c.hasMain ? c.main : "blue";
  const L = s(18), W = s(7);
  const ops: Op[] = [];
  for (let zz = 0; zz < 3; zz++) {
    const inset = 2 - zz;
    ops.push(box(inset + 1, L - inset, Math.min(inset, 1), W - Math.min(inset, 1), zz, zz, hull));
  }
  ops.push({ op: "slope", x: L - 1, y: 1, z: 0, width: W - 1, dir: "+x", color: hull });
  ops.push(box(2, L - 3, 1, W - 1, 3, 3, "white"));
  ops.push(box(s(5), s(11), 2, W - 2, 4, 6, "white"));
  ops.push(box(s(6), s(10), 2, 2, 5, 5, "trans light blue"));
  ops.push({ op: "ridge", x: s(5), y: Math.floor(W / 2) - 1, z: 7, width: s(11) - s(5) + 1, axis: "y", color: c.second === hull ? "red" : c.second });
  return { ops };
};

const house: Gen = (s, c) => {
  const walls = c.hasMain ? c.main : "tan";
  const roof = c.second !== walls ? c.second : "dark red";
  const W = s(12), D = s(10), H = s(4);
  const ops: Op[] = [];
  for (let zz = 0; zz < H; zz++) ops.push(box(0, W - 1, 0, 0, zz, zz, walls), box(0, W - 1, D - 1, D - 1, zz, zz, walls), box(0, 0, 0, D - 1, zz, zz, walls), box(W - 1, W - 1, 0, D - 1, zz, zz, walls));
  ops.push(box(Math.floor(W / 2) - 1, Math.floor(W / 2), 0, 0, 0, 2, "reddish brown"));
  ops.push(box(2, 3, 0, 0, 1, 2, "trans light blue"), box(W - 4, W - 3, 0, 0, 1, 2, "trans light blue"));
  let lo = 0, hi = D - 1, zz = H;
  while (hi - lo >= 3) {
    ops.push({ op: "slope", x: 0, y: lo, z: zz, width: W, dir: "-y", color: roof });
    ops.push({ op: "slope", x: 0, y: hi - 1, z: zz, width: W, dir: "+y", color: roof });
    if (hi - 2 >= lo + 2) ops.push(box(0, W - 1, lo + 2, hi - 2, zz, zz, roof));
    lo++; hi--; zz++;
  }
  if (hi - lo >= 1) ops.push({ op: "ridge", x: 0, y: lo, z: zz, width: W, axis: "y", color: roof });
  return { ops };
};

const castle: Gen = (s, c) => {
  const stone = c.hasMain ? c.main : "light gray";
  const W = s(14);
  const ops: Op[] = [];
  const H = s(5);
  for (let zz = 0; zz < H; zz++) ops.push(box(0, W - 1, 0, 1, zz, zz, stone), box(0, W - 1, W - 2, W - 1, zz, zz, stone), box(0, 1, 0, W - 1, zz, zz, stone), box(W - 2, W - 1, 0, W - 1, zz, zz, stone));
  for (const [tx, ty] of [[0, 0], [W - 4, 0], [0, W - 4], [W - 4, W - 4]]) {
    ops.push(box(tx, tx + 3, ty, ty + 3, 0, H + 2, stone));
    ops.push({ op: "box", x0: tx, x1: tx, y0: ty, y1: ty, z0: H + 3, z1: H + 3, color: stone }, { op: "box", x0: tx + 3, x1: tx + 3, y0: ty + 3, y1: ty + 3, z0: H + 3, z1: H + 3, color: stone });
  }
  ops.push({ op: "remove", x0: Math.floor(W / 2) - 1, x1: Math.floor(W / 2), y0: 0, y1: 1, z0: 0, z1: 2 });
  ops.push(box(Math.floor(W / 2) - 1, Math.floor(W / 2), 0, 1, 3, 3, "dark gray"));
  for (let x = 2; x < W - 2; x += 2) ops.push(box(x, x, 0, 0, H, H, stone));
  ops.push({ op: "box", x0: 1, x1: 1, y0: 1, y1: 1, z0: H + 4, z1: H + 5, color: c.second === stone ? "red" : c.second });
  return { ops };
};

const robot: Gen = (s, c) => {
  const main = c.hasMain ? c.main : "light gray";
  const acc = c.second !== main ? c.second : "blue";
  const ops: Op[] = [
    box(s(1), s(2), s(1), s(2), 0, s(3), "dark gray"),
    box(s(5), s(6), s(1), s(2), 0, s(3), "dark gray"),
    box(0, s(7), 0, s(3), s(3) + 1, s(3) + s(4), main),
    box(s(2), s(5), 0, 0, s(3) + 2, s(3) + 3, acc),
    box(s(2), s(5), s(1) - 1, s(3) - 1, s(3) + s(4) + 1, s(3) + s(4) + s(3), main),
  ];
  const headZ = s(3) + s(4) + 2;
  ops.push(box(s(2) + 1, s(2) + 1, 0, 0, headZ, headZ, "trans light blue"), box(s(5) - 1, s(5) - 1, 0, 0, headZ, headZ, "trans light blue"));
  ops.push(box(-0, 0, s(1), s(2), s(3) - 1, s(3) + s(4) - 1, acc));
  ops.push(box(s(7), s(7), s(1), s(2), s(3) - 1, s(3) + s(4) - 1, acc));
  return { ops: ops.map((o) => (o.op === "box" ? { ...o, x0: o.x0 + 1, x1: o.x1 + 1 } : o)) };
};

const quadruped: Gen = (s, c) => {
  const fur = c.hasMain ? c.main : "reddish brown";
  const k = s(10) / 10;
  const L = Math.round(14 * k);
  const ops: Op[] = [];
  for (const lx of [Math.round(2 * k), L - Math.round(3 * k)]) for (const ly of [Math.round(1.5 * k), Math.round(6 * k)]) ops.push(box(lx, lx + 1, ly, ly + 1, 0, Math.round(5 * k), fur));
  ops.push({ op: "ellipsoid", cx: L / 2, cy: 4.5 * k, cz: 5 * k, rx: L / 2 + 0.3, ry: 4.2 * k, rz: 2.4 * k, color: fur });
  ops.push({ op: "ellipsoid", cx: L + 1, cy: 4.5 * k, cz: 8 * k, rx: 3 * k, ry: 3 * k, rz: 2.4 * k, color: fur });
  ops.push(box(L + 1, L + 1, Math.round(4.5 * k) - 2, Math.round(4.5 * k) - 2, Math.round(10 * k), Math.round(10 * k) + 1, fur));
  ops.push(box(L + 1, L + 1, Math.round(4.5 * k) + 1, Math.round(4.5 * k) + 1, Math.round(10 * k), Math.round(10 * k) + 1, fur));
  ops.push({ op: "paint", x0: L + 3, x1: L + 4, y0: 0, y1: 20, z0: Math.round(8 * k), z1: Math.round(8 * k), color: "black" });
  ops.push(box(0, 1, Math.round(4.5 * k), Math.round(4.5 * k), Math.round(5 * k), Math.round(8 * k), fur));
  ops.push({ op: "smooth", colors: [fur], curved: false, minZ: 4 });
  return { ops };
};

const plane: Gen = (s, c) => {
  const main = c.hasMain ? c.main : "white";
  const acc = c.second !== main ? c.second : "blue";
  const L = s(15), mid = s(7);
  return {
    ops: [
      box(s(3), s(4), mid - 1, mid + 1, 0, 0, "black"),
      box(s(10), s(11), mid - 1, mid + 1, 0, 0, "black"),
      box(1, L - 2, mid - 1, mid + 1, 1, 3, main),
      { op: "curve", x: L - 1, y: mid - 1, z: 3, width: 3, dir: "+x", length: 2, color: main },
      box(L - 1, L - 1, mid - 1, mid + 1, 1, 2, main),
      box(s(6), s(9), mid - 4, mid + 3, 1, 2, main),
      box(0, 1, mid - 3, mid + 3, 3, 3, acc),
      box(0, 1, mid, mid, 4, 6, acc),
      { op: "slope", x: 2, y: mid, z: 4, width: 1, dir: "+x", color: acc },
      { op: "paint", x0: L - 4, x1: L - 3, y0: mid - 1, y1: mid + 1, z0: 3, z1: 3, color: "trans light blue" },
    ],
  };
};

const snowman: Gen = (s) => {
  const k = s(10) / 10;
  return {
    ops: [
      { op: "ellipsoid", cx: 6 * k, cy: 6 * k, cz: 2.5 * k, rx: 5.5 * k, ry: 5.5 * k, rz: 3 * k, color: "white" },
      { op: "ellipsoid", cx: 6 * k, cy: 6 * k, cz: 7 * k, rx: 4 * k, ry: 4 * k, rz: 2.4 * k, color: "white" },
      { op: "ellipsoid", cx: 6 * k, cy: 6 * k, cz: 10.5 * k, rx: 2.8 * k, ry: 2.8 * k, rz: 1.8 * k, color: "white" },
      box(Math.round(2.5 * k), Math.round(9.5 * k), Math.round(2.5 * k), Math.round(9.5 * k), Math.round(12 * k), Math.round(12 * k), "black"),
      box(Math.round(4 * k), Math.round(8 * k), Math.round(4 * k), Math.round(8 * k), Math.round(13 * k), Math.round(14 * k), "black"),
      { op: "paint", x0: 0, x1: 40, y0: 0, y1: Math.round(3.6 * k), z0: Math.round(10.5 * k), z1: Math.round(10.5 * k), color: "orange" },
      { op: "paint", x0: 0, x1: 40, y0: 0, y1: 40, z0: Math.round(8.6 * k), z1: Math.round(8.6 * k), color: "red" },
    ],
  };
};

const mushroom: Gen = (s, c) => {
  const cap = c.hasMain ? c.main : "red";
  const k = s(10) / 10;
  const cx = 6 * k + 1, cy = 6 * k + 1;
  return {
    ops: [
      { op: "cylinder", cx, cy, r: 2.2 * k, z0: 0, z1: Math.round(4 * k), color: "white" },
      { op: "ellipsoid", cx, cy, cz: 5 * k, rx: 6 * k, ry: 6 * k, rz: 3.2 * k, color: cap },
      { op: "remove", x0: 0, x1: 60, y0: 0, y1: 60, z0: 0, z1: Math.round(4 * k) },
      { op: "cylinder", cx, cy, r: 2.2 * k, z0: 0, z1: Math.round(4 * k), color: "white" },
      { op: "paint", x0: Math.round(cx) - 3, x1: Math.round(cx) - 2, y0: Math.round(cy) + 1, y1: Math.round(cy) + 2, z0: Math.round(7 * k), z1: Math.round(8 * k), color: "white" },
      { op: "smooth", colors: [cap], curved: false, minZ: Math.round(5 * k) },
    ],
  };
};

const heart: Gen = (s, c) => {
  const col = c.hasMain ? c.main : "red";
  const k = s(10) / 10;
  const ops: Op[] = [box(0, Math.round(14 * k), 0, 3, 0, 0, "white")];
  const rows = Math.round(10 * k);
  for (let zz = 1; zz <= rows; zz++) {
    const t = zz / rows;
    const half = t < 0.7 ? Math.round((7 * k) * (t / 0.7)) : Math.round(7 * k);
    const mid = Math.round(7 * k);
    if (t < 0.85) ops.push(box(mid - half, mid + half, 1, 2, zz, zz, col));
    else ops.push(box(mid - half, mid - 1, 1, 2, zz, zz, col), box(mid + 1, mid + half, 1, 2, zz, zz, col));
  }
  return { ops };
};

const FAMILIES: { words: string[]; gen: Gen; title: string }[] = [
  { words: ["truck", "lorry", "fire engine", "firetruck", "fire truck", "bus", "van", "tractor"], gen: truck, title: "Truck" },
  { words: ["car", "racer", "race car", "taxi", "jeep", "convertible", "vehicle", "buggy"], gen: car, title: "Car" },
  { words: ["rocket", "spaceship", "space ship", "shuttle", "missile"], gen: rocket, title: "Rocket" },
  { words: ["plane", "airplane", "aeroplane", "jet", "aircraft"], gen: plane, title: "Plane" },
  { words: ["boat", "ship", "yacht", "ferry", "submarine", "tugboat"], gen: boat, title: "Boat" },
  { words: ["castle", "fort", "fortress", "palace"], gen: castle, title: "Castle" },
  { words: ["cottage", "cabin", "hut"], gen: cottage, title: "Cottage" },
  { words: ["house", "home", "shop", "store", "barn", "building", "cafe", "bakery", "school", "church"], gen: house, title: "House" },
  { words: ["robot", "mech", "android"], gen: robot, title: "Robot" },
  { words: ["duck", "bird", "chicken", "goose", "penguin", "owl", "chick"], gen: duck, title: "Duck" },
  { words: ["dog", "cat", "horse", "cow", "pig", "bear", "lion", "tiger", "fox", "puppy", "kitten", "sheep", "deer", "elephant", "dinosaur", "dino", "animal"], gen: quadruped, title: "Animal" },
  { words: ["tree", "pine", "christmas tree", "forest", "plant"], gen: tree, title: "Tree" },
  { words: ["snowman"], gen: snowman, title: "Snowman" },
  { words: ["mushroom", "toadstool"], gen: mushroom, title: "Mushroom" },
  { words: ["heart", "love"], gen: heart, title: "Heart" },
];

export function findColors(prompt: string): string[] {
  const p = ` ${prompt.toLowerCase().replace(/grey/g, "gray")} `;
  const found: { c: string; at: number }[] = [];
  // longest names first so "dark red" wins over "red"
  for (const c of [...COLOR_NAMES].sort((a, b) => b.length - a.length)) {
    const at = p.indexOf(` ${c} `) >= 0 ? p.indexOf(` ${c} `) : p.indexOf(` ${c}`);
    if (at >= 0 && !found.some((f) => f.c.includes(c))) found.push({ c, at });
  }
  const aliases: Record<string, string> = { brown: "reddish brown", pink: "bright pink", purple: "dark blue", gold: "yellow", silver: "light gray", gray: "light gray", navy: "dark blue", teal: "medium azure", "light blue": "medium azure", beige: "tan" };
  for (const [a, c] of Object.entries(aliases)) {
    const at = p.indexOf(` ${a}`);
    if (at >= 0 && !found.some((f) => f.c === c)) found.push({ c, at });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.c);
}

export function matchFamily(prompt: string) {
  const p = ` ${prompt.toLowerCase()} `;
  let best: (typeof FAMILIES)[number] | null = null;
  let bestAt = Infinity;
  for (const f of FAMILIES)
    for (const w of f.words) {
      const re = new RegExp(`[^a-z]${w}(s|es)?[^a-z]`);
      const m = re.exec(p);
      if (m && m.index < bestAt) {
        best = f;
        bestAt = m.index;
      }
    }
  return best;
}

function titleFrom(prompt: string, fallback: string) {
  const t = prompt.trim().replace(/^(a|an|the|make|build|design|create)\s+/i, "").replace(/[.!?]+$/, "");
  const short = t.split(/\s+/).slice(0, 6).join(" ");
  const out = short ? short[0].toUpperCase() + short.slice(1) : fallback;
  return out.slice(0, 60);
}

export function templateBlueprint(prompt: string, tier: Tier): Blueprint {
  const bp = rawTemplateBlueprint(prompt, tier);
  const named = licensedIn(prompt).filter((w) => !["lego", "minifigure", "mini figure", "minifig"].includes(w));
  return {
    ...bp,
    title: cleanTitle(bp.title),
    summary: named.length ? `${bp.summary} We can't make licensed brands or characters, so this is our own take without their names or looks.`.slice(0, 400) : bp.summary,
  };
}

function rawTemplateBlueprint(prompt: string, tier: Tier): Blueprint {
  const colors = findColors(prompt);
  // A story scene with characters (wizards, knights, pirates, dragons...) and a whole place (farm,
  // zoo, street...) have their own planners; otherwise the first-named thing leads: "a lighthouse on
  // an island" is a lighthouse, "a cat on a sofa" is a cat
  const subj = findSubject(prompt);
  const thing = firstThingAt(prompt);
  const cast = sceneWords(prompt).some((k) => ["wizard", "knight", "pirate", "hero", "dragon", "army"].includes(k));
  const subjectFirst = subj && !cast && !namesPlace(prompt) && (thing < 0 || subjectAt(prompt) <= thing);
  if (!subjectFirst) {
    const scene = sceneBlueprint(prompt, tier);
    if (scene) return scene;
  }
  if (subjectFirst) {
    const subject = subjectBlueprint(prompt, tier, colors, titleFrom(prompt, ""));
    if (subject) return subject;
  }
  const composed = composeBlueprint(prompt, tier);
  if (composed) return composed;
  const subject = subjectBlueprint(prompt, tier, colors, titleFrom(prompt, ""));
  if (subject) return subject;
  const palette: Palette = { main: colors[0] ?? "red", second: colors[1] ?? colors[0] ?? "white", hasMain: colors.length > 0 };
  if (palette.second === palette.main) palette.second = palette.main === "white" ? "red" : "white";
  const fam = matchFamily(prompt);
  if (!fam) {
    // nothing we know: spell the subject in bricks rather than build something unrelated
    const word = cleanTitle(subjectWords(prompt));
    const bp = runBuilder(signBuilder(word), tier, colors, titleFrom(prompt, "Your sign"));
    return { ...bp, summary: `${bp.summary} The free designer doesn't know this subject yet; with the AI designer on, it designs the subject itself.` };
  }
  const gen = fam.gen;
  const k = SCALE[tier];
  const s = (v: number) => Math.round(v * k);
  const out = gen(s, palette);
  return {
    title: titleFrom(prompt, fam.title),
    summary: `A ${fam.title.toLowerCase()} built from the template library.`,
    baseplate: out.baseplate ?? null,
    ops: out.ops,
  };
}

/** The three sample models from the free proof, used on the landing page. */
export const SAMPLES: { slug: string; prompt: string; tier: Tier }[] = [
  { slug: "sports-car", prompt: "A red sports car with a black spoiler", tier: "small" },
  { slug: "rubber-duck", prompt: "A big yellow rubber duck", tier: "small" },
  { slug: "cottage", prompt: "A little white cottage with a red roof and a pine tree", tier: "small" },
];
