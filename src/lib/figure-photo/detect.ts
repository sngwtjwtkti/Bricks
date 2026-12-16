/**
 * Runs the two on-device models in the browser and hands their outputs to analyzePhoto.
 * The photo is drawn on a canvas in this tab and never uploaded: only the model files are downloaded
 * (MediaPipe's runtime from this site, the two model files from Google's public model store).
 */
import type { FaceLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";
import { analyzePhoto, CLS, type PhotoFace, type PhotoResult } from "./analyze";

const WASM_BASE = "/mediapipe";
const MODELS = {
  face: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  segment: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite",
};

let ready: Promise<{ face: FaceLandmarker; seg: ImageSegmenter }> | null = null;

/** Loads the models once per tab (about 20 MB the first time, cached after that). */
export function loadModels() {
  if (!ready) {
    ready = (async () => {
      const { FilesetResolver, FaceLandmarker, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM_BASE);
      const make = async (delegate: "GPU" | "CPU") => Promise.all([
        FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODELS.face, delegate }, runningMode: "IMAGE", numFaces: 4, outputFaceBlendshapes: true }),
        ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODELS.segment, delegate }, runningMode: "IMAGE", outputCategoryMask: true, outputConfidenceMasks: false }),
      ]);
      let pair;
      try {
        pair = await make("GPU");
      } catch {
        pair = await make("CPU");
      }
      return { face: pair[0], seg: pair[1] };
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

function faces(result: ReturnType<FaceLandmarker["detect"]>, map: (x: number, y: number) => [number, number]): PhotoFace[] {
  return result.faceLandmarks.map((pts, i) => ({
    points: pts.map((p) => { const [x, y] = map(p.x, p.y); return [x, y, p.z]; }),
    blend: Object.fromEntries((result.faceBlendshapes?.[i]?.categories ?? []).map((c) => [c.categoryName, c.score])),
  }));
}

/** Reads a photo already drawn on a canvas (at most about 640 px on its long side). */
export async function readPhoto(canvas: HTMLCanvasElement): Promise<PhotoResult> {
  const { face, seg } = await loadModels();
  const w = canvas.width, h = canvas.height;
  const rgba = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const segResult = seg.segment(canvas);
  const m = segResult.categoryMask!;
  let mask: Uint8Array = m.getAsUint8Array().slice();
  if (m.width !== w || m.height !== h) mask = resizeMask(mask, m.width, m.height, w, h);
  segResult.close();

  let found = faces(face.detect(canvas), (x, y) => [x, y]);
  if (!found.length) {
    // a small face (full-length photo): find it in the mask and look again, close up
    let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i] === CLS.faceSkin) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++; }
    if (n > 30) {
      const side = Math.max(x1 - x0, y1 - y0) * 2.2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const bx0 = Math.max(0, cx - side / 2), by0 = Math.max(0, cy - side / 2), bx1 = Math.min(w, cx + side / 2), by1 = Math.min(h, cy + side / 2);
      const crop = document.createElement("canvas");
      crop.width = 320;
      crop.height = Math.round((320 * (by1 - by0)) / (bx1 - bx0));
      crop.getContext("2d")!.drawImage(canvas, bx0, by0, bx1 - bx0, by1 - by0, 0, 0, crop.width, crop.height);
      found = faces(face.detect(crop), (x, y) => [(bx0 + x * (bx1 - bx0)) / w, (by0 + y * (by1 - by0)) / h]);
    }
  }
  return analyzePhoto({ w, h, rgba, mask, faces: found });
}

function resizeMask(src: Uint8Array, sw: number, sh: number, dw: number, dh: number) {
  const out = new Uint8Array(dw * dh);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) out[y * dw + x] = src[Math.floor((y * sh) / dh) * sw + Math.floor((x * sw) / dw)];
  return out;
}
