/**
 * Reads a photo in the browser into hints for the designer: what it is (an on-device image classifier,
 * EfficientNet-Lite0 with the 1,000 ImageNet labels, run by MediaPipe) and its main colours (catalog
 * colour names). Free: the photo never leaves the phone; only the model file (about 18 MB the first
 * time) is downloaded from Google's public model store, like the figure photo reader.
 *
 * What it can't tell on device: the style of a drawing, or things outside ImageNet's labels. The words
 * the customer types always come first; the photo adds the subject and colours.
 */
import type { ImageClassifier } from "@mediapipe/tasks-vision";
import { COLORS, isTrans } from "../engine/catalog";
import type { PhotoHints } from "./intent";

const MODEL = "https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite";
const MAX_SIDE = 768;

let ready: Promise<ImageClassifier> | null = null;

function loadClassifier() {
  if (!ready) {
    ready = (async () => {
      const { FilesetResolver, ImageClassifier } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks("/mediapipe");
      const make = (delegate: "GPU" | "CPU") => ImageClassifier.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "IMAGE", maxResults: 5 });
      try {
        return await make("GPU");
      } catch {
        return await make("CPU");
      }
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

/** Catalog colours a photo can match (solid, everyday colours; no transparent or metallic). */
const PALETTE = (Object.entries(COLORS) as [string, { rgb: readonly number[] }][]).filter(([n]) => !isTrans(n) && !/pearl|flat silver|metallic|chrome|glow/.test(n));

const toLab = (r: number, g: number, b: number): [number, number, number] => {
  const f = (c: number) => {
    c /= 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  };
  const R = f(r), G = f(g), B = f(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * h(y) - 16, 500 * (h(x) - h(y)), 200 * (h(y) - h(z))];
};
const LAB = PALETTE.map(([n, c]) => [n, toLab(c.rgb[0], c.rgb[1], c.rgb[2])] as const);

/** The 3 main colours of the middle of the picture (where the subject usually is). */
export function photoColors(data: Uint8ClampedArray, w: number, h: number): string[] {
  const votes = new Map<string, number>();
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 6000)));
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      // the middle counts more than the edges (backgrounds)
      const dx = x / w - 0.5, dy = y / h - 0.5;
      const weight = Math.max(0.05, 1 - (dx * dx + dy * dy) * 3.2);
      const lab = toLab(data[i], data[i + 1], data[i + 2]);
      let best = "", bd = Infinity;
      for (const [n, c] of LAB) {
        const d = (lab[0] - c[0]) ** 2 * 0.6 + (lab[1] - c[1]) ** 2 + (lab[2] - c[2]) ** 2;
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
      votes.set(best, (votes.get(best) ?? 0) + weight);
    }
  const total = [...votes.values()].reduce((a, b) => a + b, 0) || 1;
  return [...votes.entries()].sort((a, b) => b[1] - a[1]).filter(([, v]) => v / total > 0.08).slice(0, 3).map(([n]) => n);
}

/** Read a photo file into hints. Throws if the image can't be read. */
export async function readPhoto(file: Blob): Promise<PhotoHints> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const colors = photoColors(ctx.getImageData(0, 0, w, h).data, w, h);
  let labels: PhotoHints["labels"] = [];
  try {
    const clf = await loadClassifier();
    const out = clf.classify(canvas);
    labels = (out.classifications[0]?.categories ?? []).map((c) => ({ name: c.categoryName || c.displayName, score: Math.round(c.score * 1000) / 1000 }));
  } catch {
    // no classifier (old browser, offline): colours still help, the words do the rest
  }
  return { labels, colors, source: "device" };
}
