/**
 * The 3D figure scene (three.js only, no React): the figure built from the real part shapes, every
 * surface that carries a print (head all round, torso front and back, arms, hips and legs) mapped
 * to its print, and the studio it stands in. Used by the figure page's 3D view and by the render
 * script that makes still pictures.
 *
 * Coordinates are LDraw's, measured from the top of the torso: the figure faces -z, y points down,
 * the head spans y -24..0, the torso 0..32 and the feet end at y 72.
 */
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { isTrans, rgbOf } from "./engine/catalog";
import { colorOfCode, geoFile, getGeo } from "./engine/partgeo";
import { heldItem, hairPiece, BEARD_PART, SHIELD_SEAT } from "./figure-parts";
import { facialHairOf, type FigureSpec } from "./figure";
import { PRINT_AREAS, type PrintId } from "./figure-prints";
import { armGeometry, handFrame, handGeometry, headGeometry } from "./figure-shapes";

export const HEAD = "3626c", TORSO = "973", HIPS = "3815", LEG_R = "3816", LEG_L = "3817", ARM_R = "3818", ARM_L = "3819", HAND = "3820";
const linear = (c: string) => { const [r, g, b] = rgbOf(c); return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(); };

type M = number[]; // 3x3 row-major + translation
const T = (x: number, y: number, z: number): M => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const RX = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; };
const RZ = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
function mul(a: M, b: M): M {
  const r = new Array(12).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  for (let i = 0; i < 3; i++) r[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i];
  return r;
}
const chain = (...ms: M[]) => ms.reduce(mul);

/** How each surface is printed. */
type Surface = "head" | "torso" | "lower" | "arm" | "plain";
interface Placed { part: string; color: string; m: M; surface: Surface; /** offset from part space to figure space (unposed) */ dy?: number }

/** The parts of the figure, posed for a product photo: one arm a little forward, hands turned in. */
export function placeFigure(spec: FigureSpec): Placed[] {
  const out: Placed[] = [];
  const arms = spec.arms ?? spec.torso;
  const hands = spec.gloves ?? spec.skin;
  const legs = spec.print === "dress" ? spec.torso : spec.legs;
  out.push({ part: TORSO, color: spec.torso, m: T(0, 0, 0), surface: "torso" });
  out.push({ part: HEAD, color: spec.skin, m: T(0, -24, 0), surface: "head" });
  out.push({ part: HIPS, color: legs, m: T(0, 32, 0), surface: "lower", dy: 32 });
  out.push({ part: LEG_R, color: legs, m: T(0, 44, 0), surface: "lower", dy: 44 });
  out.push({ part: LEG_L, color: legs, m: T(0, 44, 0), surface: "lower", dy: 44 });
  if (spec.cape) out.push({ part: "4524", color: spec.cape, m: T(0, 0, 0), surface: "plain" });
  const item = heldItem(spec.accessory);
  // the arm that holds something comes forward so the item reads clearly
  // holding something: the arm comes a little forward and out, so the item stands beside the
  // figure and the face stays clear (items are the real parts, at their real size)
  const liftR = item ? -0.3 : -0.12, liftL = item?.twoHands ? -0.3 : -0.24;
  const right = chain(T(-15.552, 9, 0), RZ(item ? 0.28 : 0.17), RX(liftR));
  const left = chain(T(15.552, 9, 0), RZ(-0.17), RX(liftL));
  out.push({ part: ARM_R, color: arms, m: right, surface: "arm" });
  out.push({ part: ARM_L, color: arms, m: left, surface: "arm" });
  // hands: just past the wrist, the grip across the forearm, the C opening away from the arm
  // a held item's wrist turns outward, so the item leans away from the face
  const rHand = item ? chain(right, handFrame(false), RZ(-0.85)) : chain(right, handFrame(false));
  const lHand = chain(left, handFrame(true));
  out.push({ part: HAND, color: hands, m: rHand, surface: "plain" });
  out.push({ part: HAND, color: hands, m: lHand, surface: "plain" });
  const hp = hairPiece(spec.hair);
  if (hp.part) out.push({ part: hp.part, color: spec.hairColor, m: T(0, -24, 0), surface: "plain" });
  if (facialHairOf(spec) === "long beard") out.push({ part: BEARD_PART.part, color: spec.hairColor, m: T(0, -24, 0), surface: "plain" });
  if (item) {
    // held items sit in the grip, along the grip's axis, like in the parts' own models
    out.push({ part: item.part, color: item.color, m: chain(rHand, item.m ?? T(0, 0, 0)), surface: "plain" });
    if (spec.accessory === "sword and shield") out.push({ part: "3846", color: "flat silver", m: chain(lHand, SHIELD_SEAT), surface: "plain" });
  }
  return out;
}

/** UVs for one triangle of a printed surface, or null where it stays plain. */
function surfaceUV(s: Surface, loc: number[][], n: number[], dy: number): { id: PrintId; uv: number[] } | null {
  const nl = Math.hypot(n[0], n[1], n[2]) || 1;
  const nx = n[0] / nl, ny = n[1] / nl, nz = n[2] / nl;
  const area = (id: PrintId, f: (p: number[]) => [number, number]) => {
    const a = PRINT_AREAS[id];
    return { id, uv: loc.flatMap((p) => { const [x, y] = f(p); return [(x - a.x) / a.w, 1 - (y - a.y) / a.h]; }) };
  };
  if (s === "head") {
    if (Math.abs(ny) > 0.75) return null; // top and bottom stay plain
    // all round the head: arc length along the surface (radius 12), 0 at the front
    const r = PRINT_AREAS.face.w / (2 * Math.PI);
    const ang = loc.map(([x, , z]) => Math.atan2(x, -z));
    // keep the triangle on one side of the seam at the back
    const ref = ang[0];
    const fixed = ang.map((a) => (a - ref > Math.PI ? a - 2 * Math.PI : ref - a > Math.PI ? a + 2 * Math.PI : a));
    return { id: "face", uv: loc.flatMap(([, y], i) => [(fixed[i] * r - PRINT_AREAS.face.x) / PRINT_AREAS.face.w, 1 - (y - PRINT_AREAS.face.y) / PRINT_AREAS.face.h]) };
  }
  if (s === "torso") {
    const cy = (loc[0][1] + loc[1][1] + loc[2][1]) / 3;
    if (cy < 0) return null; // the neck post
    // the library shapes don't keep one winding, so the side a face is on decides, not its normal
    const cz = (loc[0][2] + loc[1][2] + loc[2][2]) / 3;
    if (Math.abs(nz) > 0.4 && cz < -2) return area("torsoFront", ([x, y]) => [x, y]);
    if (Math.abs(nz) > 0.4 && cz > 2) return area("torsoBack", ([x, y]) => [-x, y]);
    return null;
  }
  if (s === "lower") {
    if (Math.abs(ny) > 0.8) return null;
    const cz = (loc[0][2] + loc[1][2] + loc[2][2]) / 3;
    if (Math.abs(nz) > 0.4 && cz < -1) return area("lowerFront", ([x, y]) => [x, y + dy]);
    if (Math.abs(nz) > 0.4 && cz > 1) return area("lowerBack", ([x, y]) => [-x, y + dy]);
    if (Math.abs(nx) > 0.4) return area("lowerSide", ([, y, z]) => [-z, y + dy]);
    return null;
  }
  return null;
}

function plastic(color: string, map?: THREE.Texture | null) {
  const trans = isTrans(color);
  const metal = color === "pearl gold" || color === "flat silver" || color === "pearl light gray";
  return new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : linear(color),
    map: map ?? null,
    roughness: trans ? 0.06 : metal ? 0.35 : 0.24,
    metalness: metal ? 0.6 : 0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.1,
    specularIntensity: 0.6,
    transparent: trans,
    opacity: trans ? 0.6 : 1,
    side: THREE.DoubleSide,
  });
}

interface Batch { pos: number[]; uv: number[] | null }

/** LDraw placement (y down, front -z, units of 1/20 stud) to the scene (y up, front +z, studs). */
function toWorld(m: M): THREE.Matrix4 {
  const place = new THREE.Matrix4().set(m[0], m[1], m[2], m[9], m[3], m[4], m[5], m[10], m[6], m[7], m[8], m[11], 0, 0, 0, 1);
  const axes = new THREE.Matrix4().set(1 / 20, 0, 0, 0, 0, -1 / 20, 0, 72 / 20, 0, 0, -1 / 20, 0, 0, 0, 0, 1);
  return axes.multiply(place);
}

/** Builds the figure's meshes: every printed surface gets UVs into its print. */
export function buildFigure(spec: FigureSpec, prints: Partial<Record<PrintId, THREE.Texture>>): THREE.Group {
  const group = new THREE.Group();
  const batches = new Map<string, Batch>();
  const get = (k: string, uv: boolean) => { let b = batches.get(k); if (!b) { b = { pos: [], uv: uv ? [] : null }; batches.set(k, b); } return b; };
  const baseColor: Partial<Record<PrintId, string>> = {};
  for (const fp of placeFigure(spec)) {
    // the smooth shapes: head, arms and hands
    const smooth = fp.part === HEAD ? headGeometry() : fp.part === ARM_R ? armGeometry(false) : fp.part === ARM_L ? armGeometry(true) : fp.part === HAND ? handGeometry() : null;
    if (smooth) {
      const map = fp.part === HEAD ? prints.face : fp.part === HAND ? null : prints.arm;
      smooth.applyMatrix4(toWorld(fp.m));
      const mesh = new THREE.Mesh(smooth, plastic(fp.color, map ?? null));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      continue;
    }
    const file = geoFile(fp.part) ?? (getGeo(fp.part) ? fp.part : null);
    const g = file ? getGeo(file) : undefined;
    if (!g) continue;
    const m = fp.m;
    const P = g.pos;
    for (let t = 0; t < g.col.length; t++) {
      const color = colorOfCode(g.col[t], fp.color);
      const loc = [0, 1, 2].map((k) => [P[t * 9 + k * 3], P[t * 9 + k * 3 + 1], P[t * 9 + k * 3 + 2]]);
      const e1 = [loc[1][0] - loc[0][0], loc[1][1] - loc[0][1], loc[1][2] - loc[0][2]], e2 = [loc[2][0] - loc[0][0], loc[2][1] - loc[0][1], loc[2][2] - loc[0][2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const p = fp.surface !== "plain" && color === fp.color ? surfaceUV(fp.surface, loc, n, fp.dy ?? 0) : null;
      const usable = p && prints[p.id];
      if (usable) baseColor[p.id] = fp.color;
      const key = usable ? `print:${p.id}` : `c:${color}`;
      const b = get(key, !!usable);
      for (const [x, y, z] of loc) {
        const X = m[0] * x + m[1] * y + m[2] * z + m[9], Y = m[3] * x + m[4] * y + m[5] * z + m[10], Z = m[6] * x + m[7] * y + m[8] * z + m[11];
        b.pos.push(X / 20, (72 - Y) / 20, -Z / 20);
      }
      if (usable && b.uv) b.uv.push(...p.uv);
    }
  }
  for (const [key, b] of batches) {
    let g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    if (b.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    g = toCreasedNormals(g, Math.PI / 4.2);
    const id = key.startsWith("print:") ? (key.slice(6) as PrintId) : null;
    const mat = id ? plastic(baseColor[id] ?? "white", prints[id]) : plastic(key.slice(2));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Part shape files a figure needs (body, hair piece or hat, beard and held item). */
export function figureGeoFiles(spec: FigureSpec): string[] {
  return [...new Set(placeFigure(spec).map((p) => p.part))].map((p) => geoFile(p) ?? p);
}

export const TARGET = new THREE.Vector3(0, 2.55, 0);

/** Studio: soft product-photo light on a white sweep, a contact shadow and a front three-quarter camera. */
export function makeStudio(renderer: THREE.WebGLRenderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.9;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6ddd2, 1.25));
  const front = new THREE.DirectionalLight(0xffffff, 1.0);
  front.position.set(2, 3, 12);
  scene.add(front);
  const key = new THREE.DirectionalLight(0xfff6ea, 2.3);
  key.position.set(-5, 9, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 6, bottom: -2, near: 1, far: 30 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xe4edff, 1.3);
  rim.position.set(6, 6, -7);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const holder = new THREE.Group();
  scene.add(holder);
  const camera = new THREE.PerspectiveCamera(21, 0.8, 0.5, 100);
  camera.position.set(-4.9, 4.9, 17.6);
  camera.lookAt(TARGET);
  const dispose = () => { env.dispose(); pmrem.dispose(); };
  const setFigure = (g: THREE.Group) => {
    holder.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.MeshPhysicalMaterial | undefined;
      if (mat) { mat.map?.dispose(); mat.dispose(); }
    });
    holder.clear();
    holder.add(g);
  };
  return { scene, camera, setFigure, dispose, render: () => renderer.render(scene, camera) };
}
