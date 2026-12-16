"use client";
/**
 * 3D viewer (three.js). Draws the exact same triangle meshes as the instruction renderer
 * (lib/engine/mesh.ts + extras.ts): brick-built parts with real slopes and curves, studs,
 * minifigures, plants, windows, the brick-built dragon, glowing spell effects and the baseplate.
 * So the 3D view, the booklet and the parts list always agree.
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { isTrans, rgbOf } from "@/lib/engine/catalog";
import type { Baseplate, Element } from "@/lib/engine/design";
import type { Extra } from "@/lib/engine/extras";
import { buildBatches } from "@/lib/engine/raster";
import { loadGeos } from "@/lib/engine/partgeo";
import { modelGeoFiles } from "@/lib/engine/geo-parts";

export interface ViewerProps {
  elements: Element[];
  baseplate: Baseplate | null;
  /** Placed parts (minifigures, plants, windows, dragon...). */
  extras?: Extra[];
  /** Element indices to draw (default all). */
  visible?: number[] | null;
  /** Element indices drawn in full colour; others fade. */
  highlight?: number[] | null;
  /** Same two, for placed parts. */
  visibleExtras?: number[] | null;
  highlightExtras?: number[] | null;
  className?: string;
  autoRotate?: boolean;
}

function colorOf(name: string) {
  const [r, g, b] = rgbOf(name);
  return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear();
}

function buildScene(group: THREE.Group, props: ViewerProps) {
  const model = { elements: props.elements, baseplate: props.baseplate, extras: props.extras ?? [] };
  const vis = props.visible ? new Set(props.visible) : null;
  const visX = props.visibleExtras ? new Set(props.visibleExtras) : props.visible ? new Set<number>() : null;
  const hi = props.highlight ? new Set(props.highlight) : null;
  const hiX = props.highlightExtras ? new Set(props.highlightExtras) : props.highlight ? new Set<number>() : null;
  const batches = buildBatches(model, vis, visX);

  const materials = new Map<string, THREE.Material>();
  const mat = (color: string, faded: boolean, glow: boolean) => {
    const id = `${color}|${faded}|${glow}`;
    let m = materials.get(id);
    if (!m) {
      const trans = isTrans(color);
      const c = colorOf(color);
      // moulded ABS: a glossy clear coat over a slightly soft base, like product photos
      m = new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: trans ? 0.08 : 0.3,
        metalness: color === "pearl gold" || color === "flat silver" ? 0.55 : 0,
        clearcoat: trans ? 0.6 : 0.35,
        clearcoatRoughness: 0.18,
        transmission: 0,
        side: THREE.DoubleSide,
        transparent: trans || faded,
        opacity: faded ? 0.16 : trans ? 0.62 : 1,
        depthWrite: !faded && !trans,
        emissive: glow ? c : new THREE.Color(0, 0, 0),
        emissiveIntensity: glow ? 0.9 : 0,
      });
      materials.set(id, m);
    }
    return m;
  };

  for (const b of batches) {
    if (!b.pos.length) continue;
    const faded = b.owner === "e" ? !!hi && !hi.has(b.index) : b.owner === "x" ? !!hiX && !hiX.has(b.index) : false;
    let g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    g = toCreasedNormals(g, Math.PI / 5);
    const mesh = new THREE.Mesh(g, mat(b.color, faded, !!b.glow));
    const trans = isTrans(b.color);
    mesh.castShadow = !faded && !trans && b.owner !== "b";
    mesh.receiveShadow = !trans;
    if (trans) mesh.renderOrder = 2;
    group.add(mesh);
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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // soft studio reflections on the plastic
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a58d, 0.9));
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    scene.add(sun.target);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.55);
    fill.position.set(-30, 20, -25);
    scene.add(fill);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.52;
    const group = new THREE.Group();
    scene.add(group);
    // a soft shadow on the "table" under the model, so it stands on something
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.18 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const fit = () => {
      const box = new THREE.Box3().setFromObject(group);
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3());
      const r = box.getSize(new THREE.Vector3()).length() / 2;
      const d = (r / Math.sin((camera.fov * Math.PI) / 360)) * 0.98;
      camera.position.set(c.x - d * 0.45, c.y + d * 0.55, c.z + d * 0.72);
      camera.near = d / 50;
      camera.far = d * 10;
      camera.updateProjectionMatrix();
      controls.target.copy(c);
      controls.update();
      ground.position.set(c.x, box.min.y - 0.01, c.z);
      ground.scale.set(r * 6, r * 6, 1);
      // shadow camera covers the model
      sun.position.set(c.x - r * 0.9, c.y + r * 2.2, c.z + r * 1.1);
      sun.target.position.copy(c);
      const sc = sun.shadow.camera;
      sc.left = sc.bottom = -r * 1.3;
      sc.right = sc.top = r * 1.3;
      sc.near = 0.1;
      sc.far = r * 6;
      sc.updateProjectionMatrix();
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
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      state.current = null;
    };
  }, []);

  // fetch the real part shapes this model uses, then redraw with them (the simple shapes show until they arrive)
  const [geoTick, setGeoTick] = useState(0);
  useEffect(() => {
    let live = true;
    const files = modelGeoFiles({ elements: props.elements, extras: props.extras ?? [] });
    loadGeos(files, (f) => fetch(`/parts/${f}.json`).then((r) => (r.ok ? r.text() : null)))
      .then(() => { if (live) setGeoTick((t) => t + 1); })
      .catch(() => {});
    return () => { live = false; };
  }, [props.elements, props.extras]);

  // rebuild when the model or the step changes
  const fitKey = `${props.elements.length}|${props.extras?.length ?? 0}|${props.baseplate?.size ?? 0}|${props.elements[0]?.x ?? 0}`;
  const lastFit = useRef("");
  useEffect(() => {
    const s = state.current;
    if (!s) return;
    disposeGroup(s.group);
    if (lastFit.current !== fitKey) {
      // fit to the whole model, not just the visible step
      buildScene(s.group, { ...props, visible: null, highlight: null, visibleExtras: null, highlightExtras: null });
      s.fit();
      disposeGroup(s.group);
      lastFit.current = fitKey;
    }
    buildScene(s.group, props);
  }, [props.elements, props.extras, props.baseplate, props.visible, props.highlight, props.visibleExtras, props.highlightExtras, fitKey, geoTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (state.current) state.current.controls.autoRotate = !!props.autoRotate;
  }, [props.autoRotate]);

  return <div ref={host} className={props.className ?? "h-full w-full"} aria-label="3D model viewer: drag to turn, scroll to zoom" role="img" />;
}
