"use client";
/**
 * 3D viewer (three.js). Builds every part from the model's elements, the same way the booklet
 * renderer does, so the 3D view, the booklet and the parts list always agree.
 * Grid: x,y studs on the ground; z = brick layers (1.2 studs tall).
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { rgbOf } from "@/lib/engine/catalog";
import { indexElements, key, type Baseplate, type Element } from "@/lib/engine/design";
import { heightFn } from "@/lib/engine/render";

const H = 1.2;
const STUD_R = 0.3;
const STUD_H = 0.2;

export interface ViewerProps {
  elements: Element[];
  baseplate: Baseplate | null;
  /** Indices to draw (default all). */
  visible?: number[] | null;
  /** Indices drawn in full colour; others fade. */
  highlight?: number[] | null;
  className?: string;
  autoRotate?: boolean;
}

function colorOf(name: string) {
  const [r, g, b] = rgbOf(name);
  return new THREE.Color(r / 255, g / 255, b / 255);
}

function buildScene(group: THREE.Group, props: ViewerProps) {
  const { elements, baseplate } = props;
  const vis = props.visible ? new Set(props.visible) : null;
  const hi = props.highlight ? new Set(props.highlight) : null;
  const all = indexElements(elements);
  const vox = new Map<string, number>();
  for (const [k, i] of all.owner) if (!vis || vis.has(i)) vox.set(k, i);

  const materials = new Map<string, THREE.Material>();
  const mat = (color: string, faded: boolean) => {
    const id = `${color}|${faded}`;
    let m = materials.get(id);
    if (!m) {
      const trans = color.startsWith("trans");
      m = new THREE.MeshStandardMaterial({
        color: colorOf(color),
        roughness: 0.42,
        metalness: 0,
        side: THREE.DoubleSide,
        transparent: trans || faded,
        opacity: faded ? 0.18 : trans ? 0.7 : 1,
        depthWrite: !faded,
      });
      materials.set(id, m);
    }
    return m;
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.35 });

  // collect triangles per element
  const tris = new Map<number, number[]>();
  const studs = new Map<string, THREE.Vector3[]>();
  const push = (i: number, ...pts: [number, number, number][]) => {
    let a = tris.get(i);
    if (!a) tris.set(i, (a = []));
    for (const p of pts) a.push(p[0], p[1], p[2]);
  };
  const P = (x: number, y: number, z: number): [number, number, number] => [x, z * H, y];

  for (const [k, idx] of vox) {
    const [x, y, z] = k.split(",").map(Number);
    const e = elements[idx];
    const inf = all.info.get(k);
    const hf = heightFn(inf);
    const axis = inf ? inf.dir[1] : null;
    const h = (u: number, v: number) => (hf ? hf(axis === "x" ? u : v) : 1);
    const N = inf && inf.prof === "curve" ? 6 : inf ? 2 : 1;
    const same = (kk: string) => vox.get(kk) === idx;
    const fullNb = (kk: string) => vox.has(kk) && !all.info.has(kk);
    const quad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) => push(idx, a, b, c, a, c, d);

    // top surface
    if (!vox.has(key(x, y, z + 1)) || inf) {
      for (let s = 0; s < N; s++) {
        const a = s / N, b = (s + 1) / N;
        const q: [number, number][] = axis === "y" ? [[0, a], [1, a], [1, b], [0, b]] : [[a, 0], [b, 0], [b, 1], [a, 1]];
        const pts = q.map(([u, v]) => P(x + u, y + v, z + h(u, v)));
        quad(pts[0], pts[1], pts[2], pts[3]);
      }
      if ((!inf || inf.stud) && !vox.has(key(x, y, z + 1))) {
        const sk = `${e.color}|${hi ? hi.has(idx) : true}`;
        if (!studs.has(sk)) studs.set(sk, []);
        studs.get(sk)!.push(new THREE.Vector3(x + 0.5, (z + 1) * H + STUD_H / 2, y + 0.5));
      }
    }
    // walls: (neighbour key, start (u,v), end (u,v))
    const walls: [string, [number, number], [number, number]][] = [
      [key(x, y - 1, z), [0, 0], [1, 0]],
      [key(x + 1, y, z), [1, 0], [1, 1]],
      [key(x, y + 1, z), [1, 1], [0, 1]],
      [key(x - 1, y, z), [0, 1], [0, 0]],
    ];
    for (const [nb, p0, p1] of walls) {
      if (same(nb) || fullNb(nb)) continue;
      for (let s = 0; s < N; s++) {
        const t0 = s / N, t1 = (s + 1) / N;
        const u0 = p0[0] + (p1[0] - p0[0]) * t0, v0 = p0[1] + (p1[1] - p0[1]) * t0;
        const u1 = p0[0] + (p1[0] - p0[0]) * t1, v1 = p0[1] + (p1[1] - p0[1]) * t1;
        quad(P(x + u0, y + v0, z), P(x + u1, y + v1, z), P(x + u1, y + v1, z + h(u1, v1)), P(x + u0, y + v0, z + h(u0, v0)));
      }
    }
    if (!vox.has(key(x, y, z - 1))) quad(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z));
  }

  for (const [idx, arr] of tris) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    const faded = !!hi && !hi.has(idx);
    const mesh = new THREE.Mesh(g, mat(elements[idx].color, faded));
    group.add(mesh);
    if (!faded) group.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat));
  }

  const studGeo = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 16);
  const m4 = new THREE.Matrix4();
  for (const [sk, list] of studs) {
    const [color, lit] = sk.split("|");
    const inst = new THREE.InstancedMesh(studGeo, mat(color, lit === "false"), list.length);
    list.forEach((p, i) => inst.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
    group.add(inst);
  }

  if (baseplate) {
    const n = baseplate.size;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(n, 0.4, n), mat(baseplate.color, false));
    plate.position.set(n / 2, -0.2, n / 2);
    group.add(plate);
    const free: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!vox.has(key(i, j, 0))) free.push(new THREE.Vector3(i + 0.5, STUD_H / 2, j + 0.5));
    const inst = new THREE.InstancedMesh(studGeo, mat(baseplate.color, false), free.length);
    free.forEach((p, i) => inst.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
    group.add(inst);
  }
}

function disposeGroup(group: THREE.Group) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
  group.clear();
}

export default function BrickViewer(props: ViewerProps) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ group: THREE.Group; fit: () => void; controls: OrbitControls } | null>(null);

  // set up renderer once
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a58d, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(30, 60, 20);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-30, 20, -25);
    scene.add(fill);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.52;
    const group = new THREE.Group();
    scene.add(group);

    const fit = () => {
      const box = new THREE.Box3().setFromObject(group);
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3());
      const r = box.getSize(new THREE.Vector3()).length() / 2;
      const d = r / Math.sin((camera.fov * Math.PI) / 360) * 1.05;
      camera.position.set(c.x + d * 0.62, c.y + d * 0.5, c.z + d * 0.62);
      camera.near = d / 50;
      camera.far = d * 10;
      camera.updateProjectionMatrix();
      controls.target.copy(c);
      controls.update();
    };

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let raf = 0;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    state.current = { group, fit, controls };
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      disposeGroup(group);
      renderer.dispose();
      el.removeChild(renderer.domElement);
      state.current = null;
    };
  }, []);

  // rebuild when the model changes
  const fitKey = `${props.elements.length}|${props.baseplate?.size ?? 0}|${props.elements[0]?.x ?? 0}`;
  const lastFit = useRef("");
  useEffect(() => {
    const s = state.current;
    if (!s) return;
    disposeGroup(s.group);
    buildScene(s.group, props);
    if (lastFit.current !== fitKey) {
      // fit to the whole model, not just the visible step
      const tmp = new THREE.Group();
      buildScene(tmp, { ...props, visible: null, highlight: null });
      const saved = [...s.group.children];
      s.group.clear();
      s.group.add(...tmp.children);
      s.fit();
      disposeGroup(s.group);
      s.group.add(...saved);
      lastFit.current = fitKey;
    }
  }, [props.elements, props.baseplate, props.visible, props.highlight, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (state.current) state.current.controls.autoRotate = !!props.autoRotate;
  }, [props.autoRotate]);

  return <div ref={host} className={props.className ?? "h-full w-full"} aria-label="3D model viewer: drag to turn, scroll to zoom" role="img" />;
}
