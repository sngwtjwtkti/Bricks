// Copies MediaPipe's browser runtime into public/mediapipe so the photo reader loads it from this site.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
const from = "node_modules/@mediapipe/tasks-vision/wasm";
const to = "public/mediapipe";
if (existsSync(from)) {
  mkdirSync(to, { recursive: true });
  for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(`${from}/${f}`, `${to}/${f}`);
}
