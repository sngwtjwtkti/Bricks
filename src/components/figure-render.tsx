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
import { geoFile, getGeo, loadGeos } from "@/lib/engine/partgeo";
import type { FigureSpec } from "@/lib/figure";
import { buildFigure, FACE_BOX, figureGeoFiles, HEAD, makeStudio, TARGET, TORSO, TORSO_BOX } from "@/lib/figure-3d";
import FigurePreview, { Face, Print, rgbOf } from "./figure-preview";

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

/** Loads the shapes and prints a figure needs and builds it. */
async function figureGroup(spec: FigureSpec): Promise<THREE.Group> {
  await loadGeos(figureGeoFiles(spec), (f) => fetch(`/parts/${f}.json`).then((r) => (r.ok ? r.text() : null)));
  if (!getGeo(geoFile(HEAD) ?? HEAD) || !getGeo(geoFile(TORSO) ?? TORSO)) throw new Error("part shapes missing");
  const skin = rgbOf(spec.skin), hair = rgbOf(spec.hairColor), top = rgbOf(spec.torso), pc = rgbOf(spec.printColor);
  const [faceTex, torsoTex] = await Promise.all([
    svgTexture(<Face spec={spec} hair={hair} skin={skin} />, FACE_BOX.viewBox, css(spec.skin), FACE_BOX.w, FACE_BOX.h),
    svgTexture(<Print spec={spec} top={top} pc={pc} skin={skin} />, TORSO_BOX.viewBox, css(spec.torso), TORSO_BOX.w, TORSO_BOX.h),
  ]);
  return buildFigure(spec, faceTex, torsoTex);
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
