/**
 * Part ids. Everywhere in the engine a part is named by its BrickLink design id (what a shopper
 * or a parts supplier looks up). The LDraw library sometimes files the same part under a newer
 * name (3040 is now 3040b), so the LDraw export goes through `ldrawFile`.
 *
 * Every LDraw file named here was checked against the official LDraw parts library by
 * scripts/verify-parts.mts (report in docs/parts-check.json). BrickLink ids come from the same
 * design numbers; they were not checked on BrickLink itself (no access from the build machine).
 */

import { LIBRARY_BY_ID } from "./library";

/** BrickLink id -> LDraw file (without .dat), where they differ. */
const LDRAW_FILE: Record<string, string> = {
  "3040": "3040b",
  "3044": "3044b",
  "4073": "6141",
  "4032": "4032a",
  "3842b": "3842b",
  "44301": "44301a",
  "44302": "44302a",
  "970c00": "3815c01",
  "60616": "60616a",
  "33009": "33009-f1",
};

export function ldrawFile(part: string): string {
  return LDRAW_FILE[part] ?? LIBRARY_BY_ID[part]?.ldraw ?? part;
}

/** Ids whose LDraw file is marked obsolete in the library but still renders (the part is still sold). */
export const LDRAW_OBSOLETE_OK = new Set(["970c00"]);
