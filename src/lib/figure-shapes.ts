/**
 * Smooth figure shapes for the 3D view: the head, arms and hands turned or swept from the real
 * parts' profiles at a fine step, so they read as moulded plastic rather than the coarse library
 * meshes. All in LDraw units (y down, the figure facing -z), with UVs into their print areas.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PRINT_AREAS } from "./figure-prints";

/** The head: the real profile (LDraw 3626c) turned at 96 steps; the face print wraps all round. */
export function headGeometry(): THREE.BufferGeometry {
  const prof: [number, number][] = []; // [radius, y], top to bottom
  prof.push([0, -2.4], [3.9, -2.4], [4, -3.9], [4.3, -4], [5.7, -4], [6, -3.7], [6, -0.2], [6.3, 0]);
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; prof.push([8 + 5 * Math.sin(a), 4 - 4 * Math.cos(a)]); }
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; prof.push([8 + 5 * Math.cos(a), 17 + 4 * Math.sin(a)]); }
  prof.push([8, 21.2], [8, 23.8], [7.6, 24], [0, 24]);
  // LatheGeometry turns about +y with the profile going upward
  const pts = prof.slice().reverse().map(([r, y]) => new THREE.Vector2(r, -y));
  const seg = 96;
  const g = new THREE.LatheGeometry(pts, seg, Math.PI, Math.PI * 2);
  const pos = g.getAttribute("position") as THREE.BufferAttribute, uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const a = PRINT_AREAS.face;
  for (let i = 0; i < pos.count; i++) {
    const col = Math.floor(i / pts.length);
    const ang = (col / seg) * Math.PI * 2 - Math.PI; // 0 at the front, seam at the back
    const y = -pos.getY(i);
    uv.setXY(i, (ang * 13 - a.x) / a.w, 1 - Math.max(0, Math.min(a.h, y - a.y)) / a.h);
    // back to LDraw axes: y down, front at -z (lathe's +z is our front, so flip z)
    pos.setXYZ(i, pos.getX(i), y, -pos.getZ(i));
  }
  g.computeVertexNormals();
  // the flips above turned the faces inside out
  flipWinding(g);
  return g;
}

function flipWinding(g: THREE.BufferGeometry) {
  const idx = g.getIndex();
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); }
    idx.needsUpdate = true;
  }
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  if (n) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
}

/** Sweeps a rounded-square section along a curve, with a domed start and a flat end. */
function sweep(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => [number, number], opts: { steps: number; around: number; outward: THREE.Vector3; uvLen: number; dome: number }) {
  const { steps, around } = opts;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const len = curve.getLength();
  // a fixed side vector (outward) keeps the section from twisting
  const frames: { p: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3 }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const b = opts.outward.clone().sub(tan.clone().multiplyScalar(opts.outward.dot(tan))).normalize(); // outward, across
    const n = new THREE.Vector3().crossVectors(tan, b).normalize(); // front-back
    frames.push({ p, n, b });
  }
  // dome rings before the first frame
  const rings: { p: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3; rx: number; rz: number; v: number }[] = [];
  const tan0 = curve.getTangentAt(0);
  const [r0x, r0z] = radius(0);
  for (let k = opts.dome; k >= 1; k--) {
    const a = (k / opts.dome) * Math.PI / 2;
    const off = Math.sin(a) * Math.min(r0x, r0z) * 0.85;
    rings.push({ p: frames[0].p.clone().sub(tan0.clone().multiplyScalar(off)), n: frames[0].n, b: frames[0].b, rx: r0x * Math.cos(a) + 0.001, rz: r0z * Math.cos(a) + 0.001, v: -off });
  }
  frames.forEach((fr, i) => { const [rx, rz] = radius(i / steps); rings.push({ ...fr, rx, rz, v: (i / steps) * len }); });
  const sq = 2.6; // superellipse exponent: a rounded square
  for (const r of rings) {
    for (let j = 0; j <= around; j++) {
      const th = (j / around) * Math.PI * 2 - Math.PI; // 0 = outward
      const ct = Math.cos(th), st = Math.sin(th);
      const cx = Math.sign(ct) * Math.abs(ct) ** (2 / sq), cz = Math.sign(st) * Math.abs(st) ** (2 / sq);
      const p = r.p.clone().add(r.b.clone().multiplyScalar(cx * r.rx)).add(r.n.clone().multiplyScalar(cz * r.rz));
      pos.push(p.x, p.y, p.z);
      uv.push(th * 6, r.v);
    }
  }
  const W = around + 1;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < around; j++) {
    const a = i * W + j, b = a + 1, c2 = a + W, d = c2 + 1;
    index.push(a, c2, b, b, c2, d);
  }
  // flat end cap with a dark socket
  const last = rings[rings.length - 1], base = pos.length / 3;
  pos.push(last.p.x, last.p.y, last.p.z); uv.push(0, last.v);
  for (let j = 0; j < around; j++) index.push(base, (rings.length - 1) * W + j, (rings.length - 1) * W + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return { g, len };
}

/** Where an arm's wrist is and which way its forearm points (right arm, LDraw arm space). */
export const ARM_PATH = [new THREE.Vector3(-5.4, -2.6, 0.2), new THREE.Vector3(-5.6, 3.5, 0.4), new THREE.Vector3(-5.6, 8.6, 0.2), new THREE.Vector3(-5.3, 12.4, -3.4), new THREE.Vector3(-5.1, 14.6, -6.6)];

/**
 * The right arm (mirror x for the left): a shoulder dome, the upper arm, the bend and the forearm
 * to the wrist socket. UVs: round the arm (outside 0, front negative) and down it from the top.
 */
export function armGeometry(left = false): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(ARM_PATH, false, "centripetal");
  const { g } = sweep(curve, (t) => [4.3 - 0.9 * t, 4.7 - 1.3 * t], { steps: 40, around: 40, outward: new THREE.Vector3(-1, 0, 0), uvLen: 0, dome: 8 });
  const uv = g.getAttribute("uv") as THREE.BufferAttribute, a = PRINT_AREAS.arm;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - a.x) / a.w, 1 - (uv.getY(i) + 2.6 - a.y) / a.h);
  if (left) {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
    g.computeVertexNormals();
    flipWinding(g);
    g.computeVertexNormals();
  }
  return g;
}

/**
 * The hand: a thick C round a 3.2-unit grip, opening away from the wrist, with the wrist pin.
 * Hand space: the grip's axis is y, its centre the origin; the wrist is toward +z.
 */
export function handGeometry(): THREE.BufferGeometry {
  const R = 5.3, tw = 1.45, th = 2.5; // ring radius, half thickness across, half height along the grip
  const open = 0.72; // the opening, in radians each side of -z
  const arcSteps = 40, around = 24;
  const pos: number[] = [], index: number[] = [];
  const a0 = -Math.PI / 2 + open, a1 = (3 * Math.PI) / 2 - open; // from one lip round the back to the other
  const ring = (i: number) => a0 + ((a1 - a0) * i) / arcSteps;
  for (let i = 0; i <= arcSteps; i++) {
    const a = ring(i);
    // ring centre line in the xz plane; angle measured so a = -PI/2 points to -z (the opening)
    const cx = Math.cos(a) * R, cz = Math.sin(a) * R;
    const rad = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    // the lips taper slightly
    const tip = Math.min(1, Math.min(i, arcSteps - i) / 5);
    const k = 0.82 + 0.18 * tip;
    for (let j = 0; j <= around; j++) {
      const t = (j / around) * Math.PI * 2;
      const ct = Math.cos(t), st = Math.sin(t);
      const sx = Math.sign(ct) * Math.abs(ct) ** (2 / 2.4), sy = Math.sign(st) * Math.abs(st) ** (2 / 2.4);
      pos.push(cx + rad.x * sx * tw * k, sy * th * k, cz + rad.z * sx * tw * k);
    }
  }
  const W = around + 1;
  for (let i = 0; i < arcSteps; i++) for (let j = 0; j < around; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; index.push(a, b, c, b, d, c); }
  // round the two lips with caps
  for (const [i, dir] of [[0, -1], [arcSteps, 1]] as const) {
    const a = ring(i), base = pos.length / 3;
    const tang = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(dir * 0.9);
    pos.push(Math.cos(a) * R + tang.x, 0, Math.sin(a) * R + tang.z);
    for (let j = 0; j < around; j++) index.push(...(dir < 0 ? [base, i * W + j + 1, i * W + j] : [base, i * W + j, i * W + j + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // the wrist: a short pin from the back of the ring toward +z
  const pin = new THREE.CylinderGeometry(2.5, 2.9, 4.6, 32, 1, false);
  pin.deleteAttribute("uv");
  pin.rotateX(Math.PI / 2);
  pin.translate(0, 0, R + tw + 1.6);
  return mergeGeometries([g, pin])!;
}

/** The hand's place on the arm (arm space): just past the wrist socket, its grip across the forearm. */
export function handFrame(left = false): number[] {
  const curve = new THREE.CatmullRomCurve3(ARM_PATH, false, "centripetal");
  const end = curve.getPointAt(1), dir = curve.getTangentAt(1).normalize();
  const Z = dir.clone().negate();
  const Y = new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0), dir).normalize(); // down the grip: an item's own "down"
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  const o = end.clone().add(dir.clone().multiplyScalar(8.6));
  const m = [X.x, Y.x, Z.x, X.y, Y.y, Z.y, X.z, Y.z, Z.z, o.x, o.y, o.z];
  // the left hand mirrors the right across x (the hand itself is symmetric)
  if (left) for (const i of [1, 2, 3, 6, 9]) m[i] = -m[i];
  return m;
}

