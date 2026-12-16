/**
 * Pre-designed sub-assemblies (like the brick-built creatures in real sets): a list of real parts,
 * each with its own position and turn, connected by hinges and ball joints where the design bends.
 * Each part has a shape for the 3D views and a part number for the parts list.
 *
 * Local frame: studs, Y up, +Z forward. Shapes start at their min corner and grow +x, +y, +z.
 */
import { emitPart, geoFile, geoLoaded, placeInBox, RY_LD } from "./partgeo";
import { H, I, MeshBuilder, PLATE, RX, RY, RZ, S, T, chain, mul, type M } from "./mesh";

export type Shape =
  | { k: "brick"; w: number; d: number; plates: number; studs?: boolean }
  | { k: "slope"; w: number; d: number; plates: number; curved?: boolean }
  | { k: "wedge"; pts: [number, number][] }
  | { k: "cone"; r?: number; h?: number; tip?: number }
  | { k: "round"; r: number; plates: number }
  | { k: "bar"; len: number; r?: number }
  | { k: "ball"; r: number }
  | { k: "flame"; s: number; inner?: string }
  | { k: "tooth" }
  | { k: "eye"; pupil?: string };

export interface APart {
  part: string;
  name: string;
  color: string;
  shape: Shape;
  m: M;
  glow?: boolean;
  /** Joint or structural helper: in the parts list but not drawn separately. */
  hidden?: boolean;
}

const PLATES: Record<string, string> = {
  "1x1": "3024", "1x2": "3023", "1x3": "3623", "1x4": "3710", "1x6": "3666", "1x8": "3460",
  "2x2": "3022", "2x3": "3021", "2x4": "3020", "2x6": "3795", "2x8": "3034", "2x10": "3832",
  "4x4": "3031", "4x6": "3032", "4x8": "3035", "6x6": "3958", "6x8": "3036", "6x10": "3033",
};
const BRICKS: Record<string, string> = {
  "1x1": "3005", "1x2": "3004", "1x3": "3622", "1x4": "3010", "1x6": "3009", "1x8": "3008",
  "2x2": "3003", "2x3": "3002", "2x4": "3001", "2x6": "2456", "2x8": "3007", "2x10": "3006",
};
const TILES: Record<string, string> = { "1x1": "3070b", "1x2": "3069b", "1x3": "63864", "1x4": "2431", "1x6": "6636", "1x8": "4162", "2x2": "3068b", "2x4": "87079" };
const dims = (w: number, d: number) => `${Math.min(w, d)}x${Math.max(w, d)}`;

export class Asm {
  parts: APart[] = [];
  m: M = I;

  at(m: M, fn: () => void) {
    const prev = this.m;
    this.m = mul(prev, m);
    fn();
    this.m = prev;
  }
  private add(part: string, name: string, color: string, shape: Shape, extra: Partial<APart> = {}) {
    this.parts.push({ part, name, color, shape, m: this.m, ...extra });
  }
  brick(c: string, w: number, d: number, x = 0, y = 0, z = 0) {
    this.at(T(x, y, z), () => this.add(BRICKS[dims(w, d)] ?? "3001", `Brick ${dims(w, d).replace("x", " x ")}`, c, { k: "brick", w, d, plates: 3 }));
  }
  plate(c: string, w: number, d: number, x = 0, y = 0, z = 0) {
    this.at(T(x, y, z), () => this.add(PLATES[dims(w, d)] ?? "3020", `Plate ${dims(w, d).replace("x", " x ")}`, c, { k: "brick", w, d, plates: 1 }));
  }
  tile(c: string, w: number, d: number, x = 0, y = 0, z = 0) {
    this.at(T(x, y, z), () => this.add(TILES[dims(w, d)] ?? "3068b", `Tile ${dims(w, d).replace("x", " x ")}`, c, { k: "brick", w, d, plates: 1, studs: false }));
  }
  /** Curved slope w wide, d deep, low edge facing +z, high (studless) back at z=0. */
  curve(c: string, w: number, d: number, x = 0, y = 0, z = 0, turn = 0) {
    const id = d >= 4 ? "93606" : w === 1 ? "11477" : "15068";
    const name = d >= 4 ? "Slope Curved 4 x 2" : w === 1 ? "Slope Curved 2 x 1" : "Slope Curved 2 x 2";
    this.at(chain(T(x, y, z), turnAbout(turn, w, d)), () => this.add(id, name, c, { k: "slope", w, d, plates: 3, curved: true }));
  }
  slope(c: string, w: number, d: number, x = 0, y = 0, z = 0, turn = 0) {
    const id = w === 1 ? "3040" : w === 2 ? "3039" : w === 3 ? "3038" : "3037";
    this.at(chain(T(x, y, z), turnAbout(turn, w, d)), () => this.add(id, `Slope 45 2 x ${w}`, c, { k: "slope", w, d, plates: 3 }));
  }
  wedge(c: string, part: string, name: string, pts: [number, number][], x = 0, y = 0, z = 0) {
    this.at(T(x, y, z), () => this.add(part, name, c, { k: "wedge", pts }));
  }
  cone(c: string, x = 0, y = 0, z = 0, part = "4589", name = "Cone 1 x 1", shape: Partial<Extract<Shape, { k: "cone" }>> = {}) {
    this.at(T(x, y, z), () => this.add(part, name, c, { k: "cone", ...shape }));
  }
  round(c: string, r: number, plates: number, x = 0, y = 0, z = 0, part = "3062b", name = "Brick Round 1 x 1") {
    this.at(T(x, y, z), () => this.add(part, name, c, { k: "round", r, plates }));
  }
  bar(c: string, len: number, part = "30374", name = "Bar 4L", r = 0.16) {
    this.add(part, name, c, { k: "bar", len, r });
  }
  ball(c: string, r = 0.5, part = "14417", name = "Plate 1 x 2 with Ball Joint") {
    this.add(part, name, c, { k: "ball", r });
  }
  joint(part: string, name: string, c: string) {
    this.add(part, name, c, { k: "ball", r: 0 }, { hidden: true });
  }
  flame(c: string, s = 1, inner = "trans yellow") {
    this.add("64647", "Flame", c, { k: "flame", s, inner }, { glow: true });
  }
  tooth(c: string, x = 0, y = 0, z = 0) {
    this.at(T(x, y, z), () => this.add("49668", "Plate 1 x 1 with Tooth", c, { k: "tooth" }));
  }
  eye(c: string, pupil = "black") {
    this.add("98138", "Tile Round 1 x 1", c, { k: "eye", pupil }, { glow: true });
  }
}

/** Quarter turns about the vertical axis, keeping the part inside its w x d footprint at the origin. */
function turnAbout(turn: number, w: number, d: number): M {
  switch (((turn % 4) + 4) % 4) {
    case 1: return chain(T(0, 0, w), RY(Math.PI / 2)); // low edge faces +x
    case 2: return chain(T(w, 0, d), RY(Math.PI));
    case 3: return chain(T(d, 0, 0), RY(-Math.PI / 2)); // low edge faces -x
    default: return I;
  }
}

/**
 * The real part shape for a brick, plate, tile, slope or curve of an assembly, placed in the part's own
 * frame (min corner at the origin, low edge of a slope facing +z). Other shapes keep their drawn form.
 */
function drawReal(mb: MeshBuilder, p: APart): boolean {
  const s = p.shape;
  if (s.k !== "brick" && s.k !== "slope") return false;
  const f = geoFile(p.part);
  if (!f || !geoLoaded(f)) return false;
  const rot = s.k === "brick" ? RY_LD[s.w >= s.d ? 0 : 1] : RY_LD[0];
  const at = placeInBox(f, rot, 0, 0, s.w, s.d, 0);
  if (!at) return false;
  return emitPart(f, p.color, rot, at, (c, a, b, cc) => mb.tri(c, a, b, cc));
}

/** Draw an assembly's parts. */
export function drawAsm(mb: MeshBuilder, parts: APart[]) {
  for (const p of parts) {
    if (p.hidden) continue;
    mb.with(p.m, () => {
      const was = mb.glow;
      if (p.glow) mb.glow = true;
      if (!drawReal(mb, p)) drawShape(mb, p.color, p.shape);
      mb.glow = was;
    });
  }
}

function drawShape(mb: MeshBuilder, c: string, s: Shape) {
  switch (s.k) {
    case "brick":
      mb.box(c, 0.01, 0, 0.01, s.w - 0.01, s.plates * PLATE, s.d - 0.01);
      if (s.studs !== false) mb.studs(c, 0, s.plates * PLATE, 0, s.w, s.d);
      return;
    case "slope": {
      const hh = s.plates * PLATE, lip = hh / 3;
      const prof: [number, number][] = [[0, 0], [s.d, 0], [s.d, lip]];
      if (s.curved) {
        for (let i = 1; i <= 8; i++) {
          const t = i / 8; // from front to back
          const zz = s.d - t * (s.d - 0.0);
          prof.push([zz, lip + (hh - lip) * Math.sin((t * Math.PI) / 2)]);
        }
      } else {
        prof.push([1, hh], [0, hh]);
      }
      extrudeX(mb, c, prof, 0.01, s.w - 0.01);
      if (!s.curved) for (let i = 0; i < s.w; i++) mb.stud(c, i + 0.5, hh, 0.5);
      return;
    }
    case "wedge":
      mb.prism(c, s.pts, 0, PLATE);
      return;
    case "cone":
      mb.frustum(c, 0.5, 0, 0.5, s.r ?? 0.48, s.tip ?? 0.12, (s.h ?? 1) * H * 0.85, 12);
      return;
    case "round":
      mb.cyl(c, 0.5, 0, 0.5, s.r, s.plates * PLATE, 14);
      return;
    case "bar":
      mb.with(RX(Math.PI / 2), () => mb.cyl(c, 0, 0, 0, s.r ?? 0.16, s.len, 8));
      return;
    case "ball":
      if (s.r > 0) mb.ellipsoid(c, [0, 0, 0], [s.r, s.r, s.r], 10, 6);
      return;
    case "flame": {
      const k = s.s;
      mb.frustum(c, 0, 0, 0, 0.36 * k, 0.3 * k, 0.3 * k, 10, [true, false]);
      mb.frustum(c, 0, 0.3 * k, 0, 0.3 * k, 0, 0.9 * k, 10, [false, false]);
      mb.frustum(s.inner ?? "trans yellow", 0.04 * k, 0.08 * k, 0.04 * k, 0.2 * k, 0, 0.6 * k, 8, [false, false]);
      return;
    }
    case "tooth":
      mb.box(c, 0.02, 0, 0.02, 0.98, PLATE, 0.98);
      mb.with(T(0.5, PLATE, 0.5), () => mb.prism(c, [[-0.35, 0.3], [0.35, 0.3], [0, -0.55]], 0, 0.2));
      mb.frustum(c, 0.5, PLATE, 0.5, 0.25, 0.02, 0.45, 6);
      return;
    case "eye":
      // a round tile facing +z, centred on the origin
      mb.with(RX(Math.PI / 2), () => {
        mb.cyl(c, 0, -0.24, 0, 0.44, 0.24, 14);
        mb.cyl(s.pupil ?? "black", 0, 0, 0, 0.16, 0.03, 8);
      });
      return;
  }
}

/** Extrude a profile drawn in the (z, y) plane along x from x0 to x1 (convex profile). */
function extrudeX(mb: MeshBuilder, c: string, prof: [number, number][], x0: number, x1: number) {
  const n = prof.length;
  for (let i = 0; i < n; i++) {
    const [za, ya] = prof[i], [zb, yb] = prof[(i + 1) % n];
    mb.quad(c, [x0, ya, za], [x0, yb, zb], [x1, yb, zb], [x1, ya, za]);
  }
  for (let i = 1; i + 1 < n; i++) {
    mb.tri(c, [x0, prof[0][1], prof[0][0]], [x0, prof[i + 1][1], prof[i + 1][0]], [x0, prof[i][1], prof[i][0]]);
    mb.tri(c, [x1, prof[0][1], prof[0][0]], [x1, prof[i][1], prof[i][0]], [x1, prof[i + 1][1], prof[i + 1][0]]);
  }
}

/** Parts list lines of an assembly. */
export function asmParts(parts: APart[]) {
  const m = new Map<string, { part: string; name: string; color: string; qty: number }>();
  for (const p of parts) {
    const k = `${p.part}|${p.color}`;
    const cur = m.get(k) ?? { part: p.part, name: p.name, color: p.color, qty: 0 };
    cur.qty++;
    m.set(k, cur);
  }
  return [...m.values()];
}

export interface DragonColors {
  body: string;
  belly: string;
  wings: string;
  horns: string;
  eyes: string;
  fire: boolean;
}

/**
 * A brick-built dragon, about 10 x 16 studs on four feet, neck raised on hinges, wings spread on
 * ball joints, jaw open. Roughly 130 parts. Faces +z.
 */
export function dragonAssembly(col: DragonColors): APart[] {
  const a = new Asm();
  const { body, belly, wings, horns } = col;
  const P = PLATE;
  // ---- legs: feet with claws, two bricks tall ----
  const leg = (x: number, z: number, deep: number) => {
    a.plate(body, 2, deep + 1, x, 0, z);
    a.tooth(horns, x, P, z + deep);
    a.tooth(horns, x + 1, P, z + deep);
    a.brick(body, 2, deep, x, P, z);
    a.brick(body, 2, deep, x, P + H, z);
  };
  leg(2, 2, 3);
  leg(6, 2, 3);
  leg(2, 9, 2);
  leg(6, 9, 2);
  const y0 = P + 2 * H; // 2.8: underside of the body
  // ---- body ----
  for (const x of [2, 4, 6]) a.plate(belly, 2, 10, x, y0, 2);
  for (const x of [2, 4, 6]) a.brick(body, 2, 10, x, y0 + P, 2);
  const y2 = y0 + P + H; // 4.4
  a.brick(body, 2, 10, 4, y2, 2);
  for (let z = 2; z < 12; z += 2) {
    a.curve(body, 2, 2, 2, y2, z, 3); // left side rounds outward (-x)
    a.curve(body, 2, 2, 6, y2, z, 1); // right side (+x)
  }
  // chest and rump
  for (const x of [2, 4, 6]) a.curve(belly, 2, 2, x, y0 + P, 12, 0);
  for (const x of [2, 4, 6]) a.curve(body, 2, 2, x, y0 + P, 0, 2);
  const y3 = y2 + H; // 5.6
  a.brick(body, 2, 8, 4, y3, 3);
  a.curve(body, 2, 2, 4, y3, 11, 0);
  // spine spikes
  for (const [i, z] of [3, 5, 7, 9].entries()) a.cone(horns, 4 + (i % 2), y3 + H, z, "4589", "Cone 1 x 1", { tip: 0.04, h: 0.9 });

  // ---- neck: two hinged segments rising forward ----
  a.at(T(5, y3 + 0.2, 11.6), () => {
    a.joint("3937", "Hinge Brick 1 x 2 Base", body);
    a.joint("6134", "Hinge Brick 2 x 2 Top", body);
    a.at(RX(-0.75), () => {
      a.brick(body, 2, 3, -1, -0.6, -0.4);
      a.plate(belly, 2, 3, -1, -1.0, -0.4);
      a.curve(body, 2, 2, -1, 0.6, 0.6, 0);
      a.at(T(0, 0, 2.4), () => {
        a.joint("3937", "Hinge Brick 1 x 2 Base", body);
        a.joint("6134", "Hinge Brick 2 x 2 Top", body);
        a.at(RX(0.25), () => {
          a.brick(body, 2, 3, -1, -0.6, -0.2);
          a.plate(belly, 2, 3, -1, -1.0, -0.2);
          a.cone(horns, -0.5, 0.6, 0.6, "4589", "Cone 1 x 1", { tip: 0.04, h: 0.8 });
          // ---- head ----
          a.at(chain(T(0, 0.2, 2.3), RX(0.75)), () => {
            a.joint("14704", "Plate 1 x 2 with Ball Socket", body);
            a.plate(body, 4, 6, -2, -0.6, -1);
            a.brick(body, 2, 2, -2, -0.2, -1);
            a.brick(body, 2, 2, 0, -0.2, -1);
            a.curve(body, 2, 4, -2, -0.2, 1, 0);
            a.curve(body, 2, 4, 0, -0.2, 1, 0);
            a.curve(body, 2, 2, -1, 1.0, -1, 0); // brow
            a.plate(body, 1, 2, -2, 1.0, -1);
            a.plate(body, 1, 2, 1, 1.0, -1);
            // horns swept back
            for (const sx of [-1.5, 1.5])
              a.at(chain(T(sx, 1.4, -0.4), RX(-1.05), RZ(sx * 0.25)), () => a.cone(horns, -0.5, 0, -0.5, "53451", "Barb / Claw", { r: 0.32, tip: 0.02, h: 1.6 }));
            // eyes on the sides of the head
            for (const sx of [-1, 1])
              a.at(chain(T(sx * 2.02, 0.55, 0.3), RY((sx * Math.PI) / 2)), () => {
                a.joint("87087", "Brick 1 x 1 with Stud on Side", body);
                a.eye(col.eyes);
              });
            // upper teeth
            for (const sx of [-1.4, 0.4]) a.at(chain(T(sx, -0.6, 4.2), RX(Math.PI)), () => a.cone("white", 0, 0, -1, "49668", "Plate 1 x 1 with Tooth", { r: 0.18, tip: 0.01, h: 0.35 }));
            // open lower jaw
            a.at(chain(T(0, -0.6, -1), RX(0.42)), () => {
              a.joint("2429", "Hinge Plate 1 x 4 Swivel Base", belly);
              a.plate(belly, 2, 6, -2, -P, 0);
              a.plate(belly, 2, 6, 0, -P, 0);
              for (const sx of [-1.7, 0.7]) for (const zz of [3.5, 4.6]) a.cone("white", sx, 0, zz, "49668", "Plate 1 x 1 with Tooth", { r: 0.18, tip: 0.01, h: 0.35 });
            });
            if (col.fire)
              a.at(chain(T(0, -0.6, 5.2), RX(Math.PI / 2 - 0.2)), () => {
                a.at(T(0, 0, 0), () => a.flame("trans orange", 1.0));
                a.at(T(0.1, 0.9, 0.1), () => a.flame("trans orange", 1.3));
                a.at(T(-0.1, 2.0, -0.1), () => a.flame("trans red", 1.5, "trans orange"));
                a.at(T(0.15, 3.2, 0.1), () => a.flame("trans orange", 1.2));
              });
          });
        });
      });
    });
  });

  // ---- tail: segments curling back and down ----
  a.at(T(5, y0 + P, 1), () => {
    const segs: [number, number, number][] = [[2, 3, 0.18], [2, 2, -0.3], [1, 3, -0.35], [1, 2, 0.3]];
    let m: M = I;
    for (const [w, d, yaw] of segs) {
      m = mul(m, chain(RY(yaw), RX(0.12)));
      a.at(m, () => {
        a.joint("3937", "Hinge Brick 1 x 2 Base", body);
        a.brick(body, w, d, -w / 2, -0.3, -d);
        if (w === 2) a.cone(horns, -0.5, H - 0.3, -d + 0.4, "4589", "Cone 1 x 1", { tip: 0.04, h: 0.7 });
      });
      m = mul(m, T(0, 0, -d + 0.15));
    }
    a.at(chain(m, RY(0.4)), () => a.curve(body, 1, 2, -0.5, -0.3, -2, 2));
  });

  // ---- wings: ball joints on the shoulders, wedge-plate membrane over finger bars ----
  const wing = (side: 1 | -1) => {
    const root = chain(T(side > 0 ? 8 : 2, y3 + 0.4, 8.5), side > 0 ? I : S(-1, 1, 1), RY(0.35), RZ(0.62));
    a.at(root, () => {
      a.ball(body, 0.42);
      a.joint("14704", "Plate 1 x 2 with Ball Socket", body);
      // arm bone along the leading edge
      a.at(chain(T(0, 0.25, 0), RY(Math.PI / 2)), () => a.bar(body, 4.2, "30374", "Bar 4L", 0.2));
      a.at(chain(T(4.1, 0.25, 0), RY(Math.PI / 2 - 0.08)), () => a.bar(body, 4.4, "30374", "Bar 4L", 0.15));
      a.at(T(4.1, 0.25, 0), () => a.ball(body, 0.26, "4073", "Plate Round 1 x 1"));
      // finger bones fanning back
      for (const ang of [0.55, 1.05, 1.55]) a.at(chain(T(4.1, 0.25, 0), RY(Math.PI / 2 + ang)), () => a.bar(body, 3.6 - ang, "87994", "Bar 3L", 0.1));
      // membrane: three wedge plates, scalloped trailing edge
      const L = side > 0 ? ["50304", "Wedge Plate 8 x 3 Right"] : ["50305", "Wedge Plate 8 x 3 Left"];
      const M6 = side > 0 ? ["54383", "Wedge Plate 6 x 3 Right"] : ["54384", "Wedge Plate 6 x 3 Left"];
      const M4 = side > 0 ? ["41769", "Wedge Plate 4 x 2 Right"] : ["41770", "Wedge Plate 4 x 2 Left"];
      a.wedge(wings, L[0], L[1], [[0, 0], [0, -3.2], [5.6, -1.6], [8.5, 0.1], [8.4, 0.5], [0, 0.5]], 0, 0, 0);
      a.wedge(wings, M6[0], M6[1], [[0, -2.6], [0, -4.6], [2.4, -3.2], [5.6, -1.4], [4.6, -1.0]], 0, -P, 0);
      a.wedge(wings, M4[0], M4[1], [[0, -4.0], [0, -5.4], [1.6, -4.2], [2.6, -3.0]], 0, -2 * P, 0);
      a.cone(horns, 8.0, 0.1, -0.3, "53451", "Barb / Claw", { r: 0.22, tip: 0.01, h: 0.6 });
    });
  };
  wing(1);
  wing(-1);
  return a.parts;
}
