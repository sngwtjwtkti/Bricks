/**
 * Rule-based edits, used when no AI key is set (and as the fallback when Claude fails).
 * Handles colour swaps and baseplates; anything else rebuilds the template with the request added.
 */
import type { Blueprint, Tier } from "./blueprint";
import { isColor } from "./catalog";
import { findColors, templateBlueprint } from "./templates";

/** Every colour named anywhere in an op (shape colours, walls, roofs, minifigure parts...). */
function colorsIn(v: unknown, out: string[]) {
  if (typeof v === "string") {
    if (isColor(v)) out.push(v);
  } else if (Array.isArray(v)) v.forEach((x) => colorsIn(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "op" && k !== "label" && k !== "t") colorsIn(x, out);
  return out;
}

function colorUse(bp: Blueprint) {
  const n = new Map<string, number>();
  for (const op of bp.ops) for (const c of colorsIn(op, [])) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

function swapIn<T>(v: T, from: string, to: string): T {
  if (typeof v === "string") return (v === from ? to : v) as T;
  if (Array.isArray(v)) return v.map((x) => swapIn(x, from, to)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "op" || k === "label" || k === "t" ? x : swapIn(x, from, to)])) as T;
  return v;
}

function swap(bp: Blueprint, from: string, to: string): Blueprint {
  return {
    ...bp,
    ops: bp.ops.map((op) => swapIn(op, from, to)),
    baseplate: bp.baseplate && bp.baseplate.color === from ? { ...bp.baseplate, color: to } : bp.baseplate,
  };
}

export function mockEdit(prev: Blueprint, instruction: string, tier: Tier, originalPrompt: string): { blueprint: Blueprint; note: string } {
  const text = instruction.toLowerCase();
  if (/(no|remove|without|drop)\b.*\bbase ?plate/.test(text)) {
    return { blueprint: { ...prev, baseplate: null }, note: "Removed the baseplate." };
  }
  if (/\bbase ?plate\b/.test(text)) {
    const color = findColors(text)[0] ?? "green";
    return { blueprint: { ...prev, baseplate: { size: tier === "small" ? 16 : 32, color } }, note: `Added a ${color} baseplate.` };
  }
  const named = findColors(text);
  const used = colorUse(prev);
  if (named.length >= 2 && used.includes(named[0])) {
    return { blueprint: swap(prev, named[0], named[1]), note: `Changed ${named[0]} parts to ${named[1]}.` };
  }
  if (named.length >= 1 && used.length) {
    const to = named[named.length - 1];
    const from = used.find((c) => c !== to && !["black", "white", "trans light blue"].includes(c)) ?? used[0];
    if (from !== to) return { blueprint: swap(prev, from, to), note: `Changed ${from} parts to ${to}.` };
  }
  const blueprint = templateBlueprint(`${originalPrompt}. ${instruction}`, tier);
  return { blueprint, note: "Rebuilt the design with your change (simple mode: the AI designer is off, so only colour and baseplate edits are exact)." };
}
