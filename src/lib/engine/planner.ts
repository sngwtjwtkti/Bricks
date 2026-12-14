/**
 * Planner: turns a description (or an edit request) into a blueprint.
 *
 * - With ANTHROPIC_API_KEY set, Claude writes the blueprint (structured output), the builder turns it
 *   into parts, and if the build has problems Claude gets one repair round with the builder's report.
 * - Without a key (demo mode, tests), or if Claude fails, the template planner answers instead.
 *
 * Cost is tracked per call so the app can show it and stop at a per-design cap.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { COLOR_NAMES } from "./catalog";
import { BlueprintSchema, TIERS, type Blueprint, type Tier } from "./blueprint";
import { buildModel, type Model } from "./build";
import { templateBlueprint } from "./templates";
import { mockEdit } from "./edit";

export type Quality = "standard" | "premium";

export interface PlanResult {
  blueprint: Blueprint;
  model: Model;
  engine: "claude" | "template" | "remote";
  costUsd: number;
  notes: string[];
}

// Prices per million tokens (input, output). Assumption: list prices from the Claude docs, Dec 2026.
const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
};

export function plannerModel(quality: Quality) {
  return quality === "premium"
    ? process.env.CLAUDE_PREMIUM_MODEL || "claude-opus-5-5"
    : process.env.CLAUDE_MODEL || "claude-haiku-5-5";
}

export const COST_CAP_USD = Number(process.env.DESIGN_COST_CAP_USD || 1.5);

export function aiEnabled() {
  return !!process.env.ANTHROPIC_API_KEY && process.env.DESIGN_ENGINE !== "template";
}

function costOf(model: string, usage: { input_tokens: number; output_tokens: number } | undefined) {
  if (!usage) return 0;
  const [i, o] = PRICES[model] ?? [4, 20];
  return (usage.input_tokens * i + usage.output_tokens * o) / 1e6;
}

const SYSTEM = (tier: Tier) => {
  const t = TIERS[tier];
  return `You design buildable brick models (studded toy bricks) from a short description.
You answer with a blueprint: a list of shape operations on a grid. A builder program turns the shapes into real parts (bricks, 45 degree slopes, curved slopes, roof ridges), checks that everything connects, and writes instructions.

GRID
- x and y are in studs, 0..${t.maxX - 1} and 0..${t.maxY - 1}. z is in brick layers, 0..${t.maxZ - 1}; one layer is 1.2 studs tall, so a cube needs about 5 studs wide by 4 layers tall.
- Ranges are inclusive (x0..x1). Anything outside the grid is cut off.
- The model must stand on z=0 (or on the baseplate) and every part must connect to the rest through studs: a shape only holds if something sits on top of it or under it with overlap. Shapes that only touch sideways fall off.
- Budget: at most ${t.maxPieces} pieces. A solid box of N cells uses roughly N/4 pieces.

OPERATIONS (all fields required)
- box: solid block. ellipsoid/cylinder/cone: rounded solids (cylinder and cone are vertical; hcylinder lies along x or y, cz in layers, r in studs, a0..a1 along its axis).
- remove: carve out a block. paint: recolour cells that already exist.
- slope: a row of 45 degree slopes at layer z starting at (x,y), "width" along the row, falling toward "dir". It sits on cells below it.
- curve: like slope but curved, length 2 or 4 deep.
- ridge: a roof ridge 2 deep along axis, "width" long.
- smooth: turn the exposed top edges of the listed colours into slopes from layer minZ up (use for animals, rounded shapes). Put it last.
- baseplate: 16 or 32 studs square, or null. Use one for scenes (houses with gardens); not for vehicles, animals or objects.

COLOURS (only these names): ${COLOR_NAMES.join(", ")}.

RULES
- Make it recognisable from a few iconic features: silhouette first, then 2-4 colours, then small details (eyes, windows, wheels).
- Keep it sturdy: overlap parts by at least one layer, give legs and wheels something above them, avoid single-stud towers.
- Never use trademarked names, brand logos or licensed characters in the title or summary. Never mention LEGO.
- No minifigures or people figures; a person becomes a statue-style build.
- title: short and friendly (max 60 characters). summary: one sentence about the build.`;
};

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic();
  return client;
}

async function askForBlueprint(model: string, tier: Tier, user: string): Promise<{ bp: Blueprint | null; cost: number; note?: string }> {
  const c = anthropic();
  const params = {
    model,
    max_tokens: 16000,
    system: SYSTEM(tier),
    messages: [{ role: "user" as const, content: user }],
  };
  try {
    const res = await c.messages.parse({ ...params, output_config: { format: zodOutputFormat(BlueprintSchema) } });
    const cost = costOf(model, res.usage);
    if (res.stop_reason === "refusal") return { bp: null, cost, note: "Claude declined this request." };
    if (res.parsed_output) {
      const ok = BlueprintSchema.safeParse(res.parsed_output);
      if (ok.success) return { bp: ok.data, cost };
    }
    return { bp: null, cost, note: "Claude's answer did not match the blueprint format." };
  } catch (err) {
    // Structured outputs can reject very large schemas; fall back to plain JSON in the text.
    if (!(err instanceof Anthropic.BadRequestError)) throw err;
    const res = await c.messages.create({
      ...params,
      messages: [{ role: "user", content: `${user}\n\nAnswer with only the blueprint as one JSON object with keys title, summary, baseplate, ops.` }],
    });
    const cost = costOf(model, res.usage);
    if (res.stop_reason === "refusal") return { bp: null, cost, note: "Claude declined this request." };
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    try {
      const ok = BlueprintSchema.safeParse(JSON.parse(json));
      if (ok.success) return { bp: ok.data, cost };
    } catch {
      /* fall through */
    }
    return { bp: null, cost, note: "Claude's answer could not be read." };
  }
}

function problems(m: Model, tier: Tier): string[] {
  const out: string[] = [];
  if (m.pieceCount === 0) out.push("The build came out empty: shapes may be outside the grid.");
  if (m.report.trimmed > 0) out.push(`${m.report.trimmed} parts were not connected to the main build and were removed.`);
  if (m.report.onSlopes > 0) out.push(`${m.report.onSlopes} cells sit on top of sloped parts, which has no studs.`);
  if (m.overBudget) out.push(`The build uses ${m.pieceCount} pieces; the limit for this size is ${TIERS[tier].maxPieces}.`);
  return out;
}

async function runClaude(tier: Tier, quality: Quality, first: string, notes: string[]): Promise<PlanResult | null> {
  const model = plannerModel(quality);
  let cost = 0;
  const a = await askForBlueprint(model, tier, first);
  cost += a.cost;
  if (!a.bp) {
    if (a.note) notes.push(a.note);
    return null;
  }
  let bp = a.bp;
  let built = buildModel(bp, tier);
  const issues = problems(built, tier);
  if (issues.length && cost < COST_CAP_USD) {
    const fix = await askForBlueprint(
      model,
      tier,
      `${first}\n\nYour previous blueprint:\n${JSON.stringify(bp)}\n\nThe builder reported:\n- ${issues.join("\n- ")}\nReturn a corrected full blueprint.`,
    );
    cost += fix.cost;
    if (fix.bp) {
      const second = buildModel(fix.bp, tier);
      if (problems(second, tier).length <= issues.length && second.pieceCount > 0) {
        bp = fix.bp;
        built = second;
        notes.push("Claude repaired the first draft after the stability check.");
      }
    }
  }
  if (built.pieceCount === 0) return null;
  return { blueprint: bp, model: built, engine: "claude", costUsd: cost, notes };
}

/** Optional external engine (e.g. a Modal service). Contract: POST {prompt,tier,quality} -> {blueprint}. */
async function runRemote(body: Record<string, unknown>, tier: Tier, notes: string[]): Promise<PlanResult | null> {
  const url = process.env.ENGINE_URL;
  if (!url) return null;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(process.env.ENGINE_TOKEN ? { authorization: `Bearer ${process.env.ENGINE_TOKEN}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    notes.push(`The design service answered ${res.status}.`);
    return null;
  }
  const data = (await res.json()) as { blueprint?: unknown; costUsd?: number };
  const ok = BlueprintSchema.safeParse(data.blueprint);
  if (!ok.success) return null;
  return { blueprint: ok.data, model: buildModel(ok.data, tier), engine: "remote", costUsd: data.costUsd ?? 0, notes };
}

export async function planDesign(prompt: string, tier: Tier, quality: Quality = "standard"): Promise<PlanResult> {
  const notes: string[] = [];
  try {
    const remote = await runRemote({ prompt, tier, quality }, tier, notes);
    if (remote) return remote;
    if (aiEnabled()) {
      const r = await runClaude(tier, quality, `Design this as a ${TIERS[tier].label.toLowerCase()} kit: ${prompt}`, notes);
      if (r) return r;
    }
  } catch (err) {
    notes.push(`The AI designer failed (${err instanceof Error ? err.message.slice(0, 120) : "error"}), so a template was used.`);
  }
  const blueprint = templateBlueprint(prompt, tier);
  if (!aiEnabled()) notes.push("Designed with the built-in templates (no AI key is set).");
  return { blueprint, model: buildModel(blueprint, tier), engine: "template", costUsd: 0, notes };
}

export async function planEdit(prev: Blueprint, instruction: string, tier: Tier, originalPrompt: string, quality: Quality = "standard"): Promise<PlanResult> {
  const notes: string[] = [];
  try {
    const remote = await runRemote({ prompt: originalPrompt, tier, quality, edit: instruction, blueprint: prev }, tier, notes);
    if (remote) return remote;
    if (aiEnabled()) {
      const r = await runClaude(
        tier,
        quality,
        `The customer asked for: ${originalPrompt}\nCurrent blueprint:\n${JSON.stringify(prev)}\n\nChange it like this: ${instruction}\nKeep everything else the same. Return the full new blueprint.`,
        notes,
      );
      if (r) return r;
    }
  } catch (err) {
    notes.push(`The AI designer failed (${err instanceof Error ? err.message.slice(0, 120) : "error"}), so a simple edit was used.`);
  }
  const { blueprint, note } = mockEdit(prev, instruction, tier, originalPrompt);
  notes.push(note);
  return { blueprint, model: buildModel(blueprint, tier), engine: "template", costUsd: 0, notes };
}
