/** Server side: load baked part shapes from public/parts on disk (booklet, previews, scripts). */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { addGeo, geoLoaded } from "./partgeo";
import { modelGeoFiles } from "./geo-parts";
import type { Extra } from "./extras";

export function loadGeoFilesFromDisk(files: Iterable<string>) {
  for (const f of files) {
    if (geoLoaded(f)) continue;
    const path = join(process.cwd(), "public", "parts", `${f}.json`);
    if (existsSync(path)) try { addGeo(f, readFileSync(path, "utf8")); } catch { /* keep the drawn fallback */ }
  }
}

export function loadModelGeos(model: { elements: { part: string }[]; extras?: Extra[] }) {
  loadGeoFilesFromDisk(modelGeoFiles(model));
}

export function loadGeosFromDisk(parts: Iterable<string>) {
  loadGeoFilesFromDisk(modelGeoFiles({ elements: [...parts].map((part) => ({ part })) }));
}
