"use client";
/**
 * A Wishbrick figure in 3D, made from the real part shapes (head, torso, arms, hands, hips, legs and
 * the real hair piece or hat), with the face printed on the head and the top's print on the torso,
 * under soft studio light, like a product photo. Drag to turn it. Until the shapes arrive (or where
 * WebGL is missing) the flat drawing shows instead.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { isTrans } from "@/lib/engine/catalog";
import { figParts } from "@/lib/engine/figgeo";
import { colorOfCode, geoFile, getGeo, loadGeos } from "@/lib/engine/partgeo";
import { figureToFig, type FigureSpec } from "@/lib/figure";
import FigurePreview, { Face, Print, rgbOf } from "./figure-preview";

const HEAD = "3626c", TORSO = "973";

/** Draws an SVG element (rendered by React into a detached node) onto a canvas texture. */
async function svgTexture(node: React.ReactElement, viewBox: string, bg: string, w: number, h: number): Promise<THREE.CanvasTexture> {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} width={w} height={h} preserveAspectRatio="none"><rect x="-500" y="-500" width="1200" height="1200" fill={bg} />{node}</svg>));
  const markup = host.innerHTML;
  root.unmount();
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(img, 0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const css = (c: string) => { const [r, g, b] = rgbOf(c); return `rgb(${r},${g},${b})`; };
const linear = (c: string) => { const [r, g, b] = rgbOf(c); return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(); };

function plastic(color: string, map?: THREE.Texture) {
  const trans = isTrans(color);
  return new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : linear(color),
    map: map ?? null,
    roughness: trans ? 0.08 : 0.32,
    metalness: color === "pearl gold" || color === "flat silver" ? 0.55 : 0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    transparent: trans,
    opacity: trans ? 0.6 : 1,
    side: THREE.DoubleSide,
  });
}

interface Batch { pos: number[]; uv: number[] | null }

/** Builds the figure's meshes: printed head and torso fronts get UVs into their print textures. */
function buildFigure(spec: FigureSpec, faceTex: THREE.Texture, torsoTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const batches = new Map<string, Batch>();
  const get = (k: string, uv: boolean) => { let b = batches.get(k); if (!b) { b = { pos: [], uv: uv ? [] : null }; batches.set(k, b); } return b; };
  for (const fp of figParts({ ...figureToFig(spec), pose: "stand" })) {
    const file = geoFile(fp.part);
    const g = file ? getGeo(file) : undefined;
    if (!g) continue;
    const m = fp.m;
    const P = g.pos;
    const printed = fp.part === HEAD ? "face" : fp.part === TORSO ? "torso" : null;
    // short sleeves: the arms are skin-coloured
    if ((fp.part === "3818" || fp.part === "3819") && spec.arms) fp.color = spec.arms;
    for (let t = 0; t < g.col.length; t++) {
      const color = colorOfCode(g.col[t], fp.color);
      const loc = [0, 1, 2].map((k) => [P[t * 9 + k * 3], P[t * 9 + k * 3 + 1], P[t * 9 + k * 3 + 2]]);
      // local normal, to tell the front faces (the figure faces -z in LDraw)
      const e1 = [loc[1][0] - loc[0][0], loc[1][1] - loc[0][1], loc[1][2] - loc[0][2]], e2 = [loc[2][0] - loc[0][0], loc[2][1] - loc[0][1], loc[2][2] - loc[0][2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const nl = Math.hypot(n[0], n[1], n[2]) || 1;
      const cz = (loc[0][2] + loc[1][2] + loc[2][2]) / 3, cy = (loc[0][1] + loc[1][1] + loc[2][1]) / 3;
      let uvs: number[] | null = null;
      if (printed === "face" && color === fp.color && cz < -2 && cy > -0.5 && cy < 24) {
        // straight-on projection: the print looks as drawn when seen from the front
        uvs = loc.flatMap(([x, y]) => [(x + 13) / 26, 1 - y / 22]);
      } else if (printed === "torso" && color === fp.color && Math.abs(n[2] / nl) > 0.55 && cz < -5 && cy > -0.5) {
        uvs = loc.flatMap(([x, y]) => {
          const v = Math.max(0, Math.min(1, y / 32));
          const halfW = 14 + 5 * v, halfS = 34 + 8 * v; // real torso and the drawing's trapezoid
          const sx = 100 + (x / halfW) * halfS;
          return [(sx - 58) / 84, 1 - v];
        });
      }
      const key = uvs ? `print:${printed}` : `c:${color}`;
      const b = get(key, !!uvs);
      for (const [x, y, z] of loc) {
        const X = m[0] * x + m[1] * y + m[2] * z + m[9], Y = m[3] * x + m[4] * y + m[5] * z + m[10], Z = m[6] * x + m[7] * y + m[8] * z + m[11];
        b.pos.push(X / 20, -Y / 20, -Z / 20);
      }
      if (uvs && b.uv) b.uv.push(...uvs);
    }
  }
  for (const [key, b] of batches) {
    let g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    if (b.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    g = toCreasedNormals(g, Math.PI / 4.5);
    const mat = key === "print:face" ? plastic(spec.skin, faceTex) : key === "print:torso" ? plastic(spec.torso, torsoTex) : plastic(key.slice(2));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

const FIG_FILES = ["3626c", "973", "3815", "3816", "3817", "3818", "3819", "3820", "6132", "3846", "3847", "4497", "30374", "30153", "3959", "4499", "6124"];

/** Loads the shapes and prints a figure needs and builds it. */
async function figureGroup(spec: FigureSpec): Promise<THREE.Group> {
  const hairPart = figureToFig(spec).hair;
  const files = [...FIG_FILES, ...(hairPart ? [hairPart] : [])].map((p) => geoFile(p)).filter((f): f is string => !!f);
  await loadGeos(files, (f) => fetch(`/parts/${f}.json`).then((r) => (r.ok ? r.text() : null)));
  if (!getGeo(geoFile(HEAD) ?? HEAD) || !getGeo(geoFile(TORSO) ?? TORSO)) throw new Error("part shapes missing");
  const skin = rgbOf(spec.skin), hair = rgbOf(spec.hairColor), top = rgbOf(spec.torso), pc = rgbOf(spec.printColor);
  const [faceTex, torsoTex] = await Promise.all([
    svgTexture(<Face spec={spec} hair={hair} skin={skin} />, "72 50 56 50", css(spec.skin), 512, 456),
    svgTexture(<Print spec={spec} top={top} pc={pc} skin={skin} />, "58 108 84 60", css(spec.torso), 512, 366),
  ]);
  return buildFigure(spec, faceTex, torsoTex);
}

const TARGET = new THREE.Vector3(0, 3.25, 0);

/** Studio: lights, a display plinth, a soft floor shadow and a front three-quarter camera. */
function makeStudio(renderer: THREE.WebGLRenderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8b8a4, 0.8));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
  key.position.set(-4, 10, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 8, bottom: -3, near: 1, far: 30 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe9ff, 1.0);
  rim.position.set(6, 5, -6);
  scene.add(rim);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 2.2), new THREE.MeshPhysicalMaterial({ color: linear("dark gray"), roughness: 0.35, clearcoat: 0.4 }));
  base.position.y = -0.2;
  base.receiveShadow = true;
  scene.add(base);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.401;
  floor.receiveShadow = true;
  scene.add(floor);
  const holder = new THREE.Group();
  scene.add(holder);
  const camera = new THREE.PerspectiveCamera(26, 0.8, 0.5, 100);
  camera.position.set(-4.2, 6.2, 15.5);
  camera.lookAt(TARGET);
  const dispose = () => { env.dispose(); pmrem.dispose(); };
  const setFigure = (g: THREE.Group) => {
    holder.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    holder.clear();
    holder.add(g);
  };
  return { scene, camera, setFigure, dispose, render: () => renderer.render(scene, camera) };
}

/** The figure in 3D, turnable by dragging. */
export default function FigureRender({ spec, size = 320 }: { spec: FigureSpec; size?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [why, setWhy] = useState("");
  const key = useMemo(() => JSON.stringify(spec), [spec]);
  const stage = useRef<ReturnType<typeof makeStudio> | null>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      queueMicrotask(() => { setFailed(true); setWhy(`webgl: ${e instanceof Error ? e.message : String(e)}`.slice(0, 120)); });
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(size, size * 1.25);
    el.appendChild(renderer.domElement);
    const studio = makeStudio(renderer);
    const controls = new OrbitControls(studio.camera, renderer.domElement);
    controls.target.copy(TARGET);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.3;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.addEventListener("change", studio.render);
    controls.update();
    stage.current = studio;
    return () => {
      controls.dispose();
      studio.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      stage.current = null;
    };
  }, [size]);

  useEffect(() => {
    let live = true;
    figureGroup(spec)
      .then((g) => {
        const s = stage.current;
        if (!live || !s) return;
        s.setFigure(g);
        s.render();
        setReady(true);
      })
      .catch((e) => { if (live) { setFailed(true); setWhy(`build: ${e instanceof Error ? e.message : String(e)}`.slice(0, 120)); } });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 1.25 }} data-figure-3d={failed ? `failed ${why}` : ready ? "ready" : "loading"}>
      <div ref={host} className={ready && !failed ? "cursor-grab active:cursor-grabbing" : "invisible absolute inset-0"} aria-label={`3D figure of ${spec.name}: drag to turn`} role="img" />
      {(!ready || failed) && <div className="absolute inset-0 flex items-center justify-center" role="img" aria-label={failed ? `3D view unavailable (${why})` : "Loading 3D view"}><FigurePreview spec={spec} size={size * 0.75} /></div>}
    </div>
  );
}

// one shared offscreen renderer for still pictures (character cards), drawn one at a time
let still: { renderer: THREE.WebGLRenderer; studio: ReturnType<typeof makeStudio> } | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** A still picture of a figure as a data URL (null where WebGL is missing). */
export function figureStill(spec: FigureSpec, w = 240): Promise<string | null> {
  const job = queue.then(async () => {
    try {
      if (!still) {
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        still = { renderer, studio: makeStudio(renderer) };
      }
      const g = await figureGroup(spec);
      still.renderer.setPixelRatio(2);
      still.renderer.setSize(w, w * 1.25);
      still.studio.setFigure(g);
      still.studio.render();
      return still.renderer.domElement.toDataURL("image/png");
    } catch {
      return null;
    }
  });
  queue = job;
  return job;
}

/** A still 3D picture of a figure (flat drawing until it is ready). */
export function FigureStill({ spec, size = 120 }: { spec: FigureSpec; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const key = JSON.stringify(spec);
  useEffect(() => {
    let live = true;
    figureStill(spec, size).then((u) => { if (live) setSrc(u); });
    return () => { live = false; };
  }, [key, size]); // eslint-disable-line react-hooks/exhaustive-deps
  return src ? <img src={src} alt={`${spec.name} figure`} width={size} height={size * 1.25} /> : <FigurePreview spec={spec} size={size * 0.8} />;
}
