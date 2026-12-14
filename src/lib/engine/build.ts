import { BASEPLATES, COLORS, PART_BY_ID } from "./catalog";
import { applyBlueprint, blueprintBounds, TIERS, type Blueprint, type Tier } from "./blueprint";
import { assemble, check, indexElements, rng, trimStrays, type Baseplate, type CheckReport, type Element } from "./design";

export interface Model {
  version: 1;
  title: string;
  elements: Element[];
  baseplate: Baseplate | null;
  dims: { x: number; y: number; z: number };
  pieceCount: number;
  report: CheckReport;
  /** Element indices added in each instruction step (the baseplate, if any, is step 1 and has no indices). */
  steps: number[][];
  overBudget: boolean;
}

export interface PartLine {
  part: string;
  name: string;
  color: string;
  bricklinkColor: number;
  ldrawColor: number;
  qty: number;
}

const MAX_PER_STEP = 10;

/** Turn a blueprint into a checked, buildable model. Deterministic for the same input. */
export function buildModel(bp: Blueprint, tier: Tier, restarts = 24): Model {
  const baseplate: Baseplate | null = bp.baseplate ? { size: bp.baseplate.size, color: bp.baseplate.color } : null;
  let best: { key: [number, number, number]; a: ReturnType<typeof assemble> } | null = null;
  for (let seed = 0; seed < restarts; seed++) {
    const design = applyBlueprint(bp, tier);
    const a = assemble(design, seed ? rng(seed) : null);
    if (!a.elements.length) break;
    const c = check(a, !!baseplate);
    const k: [number, number, number] = [c.components, c.onSlopes, a.elements.length];
    if (!best || k[0] < best.key[0] || (k[0] === best.key[0] && (k[1] < best.key[1] || (k[1] === best.key[1] && k[2] < best.key[2])))) best = { key: k, a };
    if (k[0] === 1 && k[1] === 0 && seed > 6) break; // good enough
  }
  if (!best) {
    return {
      version: 1, title: bp.title, elements: [], baseplate, dims: { x: 0, y: 0, z: 0 }, pieceCount: 0,
      report: { components: 0, floating: 0, onSlopes: 0, overhangs: 0, trimmed: 0, ok: false }, steps: [], overBudget: false,
    };
  }
  const { assembled, report } = trimStrays(best.a, !!baseplate);
  const elements = assembled.elements;
  const { stray: _stray, ...rep } = report;
  void _stray;
  const dims = boundsOf(elements, baseplate);
  const pieceCount = elements.length + (baseplate ? 1 : 0);
  return {
    version: 1,
    title: bp.title,
    elements,
    baseplate,
    dims,
    pieceCount,
    report: { ...rep, ok: rep.components === 1 && rep.floating === 0 && rep.onSlopes === 0 },
    steps: makeSteps(elements),
    overBudget: pieceCount > TIERS[tier].maxPieces,
  };
}

function boundsOf(elements: Element[], baseplate: Baseplate | null) {
  let x = baseplate?.size ?? 0, y = baseplate?.size ?? 0, z = 0;
  for (const e of elements) {
    x = Math.max(x, e.x + e.w);
    y = Math.max(y, e.y + e.d);
    z = Math.max(z, e.z + 1);
  }
  return { x, y, z };
}

/** One step per layer; big layers split into chunks of up to MAX_PER_STEP parts, back to front. */
export function makeSteps(elements: Element[]): number[][] {
  const byZ = new Map<number, number[]>();
  elements.forEach((e, i) => {
    if (!byZ.has(e.z)) byZ.set(e.z, []);
    byZ.get(e.z)!.push(i);
  });
  const steps: number[][] = [];
  for (const z of [...byZ.keys()].sort((a, b) => a - b)) {
    const ids = byZ.get(z)!.sort((a, b) => elements[a].y - elements[b].y || elements[a].x - elements[b].x);
    const chunks = Math.ceil(ids.length / MAX_PER_STEP);
    const size = Math.ceil(ids.length / chunks);
    for (let c = 0; c < chunks; c++) steps.push(ids.slice(c * size, (c + 1) * size));
  }
  return steps;
}

export function partsList(model: Pick<Model, "elements" | "baseplate">): PartLine[] {
  const counts = new Map<string, PartLine>();
  const add = (part: string, name: string, color: string, n = 1) => {
    const k = `${part}|${color}`;
    const c = COLORS[color as keyof typeof COLORS];
    const cur = counts.get(k) ?? { part, name, color, bricklinkColor: c?.bricklink ?? 0, ldrawColor: c?.ldraw ?? 0, qty: 0 };
    cur.qty += n;
    counts.set(k, cur);
  };
  if (model.baseplate) {
    const bp = BASEPLATES[model.baseplate.size];
    add(bp.part, bp.name, model.baseplate.color);
  }
  for (const e of model.elements) add(e.part, PART_BY_ID[e.part]?.name ?? e.name, e.color);
  return [...counts.values()].sort((a, b) => a.name.localeCompare(b.name) || a.color.localeCompare(b.color));
}

export { indexElements, blueprintBounds };
