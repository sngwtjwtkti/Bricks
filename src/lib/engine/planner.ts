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
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { COLOR_NAMES } from "./catalog";
import { EXTRA_KINDS, HATS, HEAD_PARTS, HOLDS, PLACEABLE_CATS, PLACEABLE_PARTS, POSES } from "./extras";
import { MONSTER_KINDS } from "./creature";
import { MAGIC_HOUSE, MAGIC_HOUSE_PROMPT } from "./showcase";
import { BlueprintSchema, OpSchema, TIERS, type Blueprint, type Tier } from "./blueprint";
import { buildModel, type Model } from "./build";
import { templateBlueprint } from "./templates";
import { composeBlueprint } from "./composer";
import { subjectBlueprint } from "./subjects";
import { findColors } from "./templates";
import { ANIMALS, AIRCRAFT, VEHICLE_KINDS } from "./scene-more";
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

const short = (t: string) => t.replace(/^(Minifig|Animal|Plant|Container|Minifig Food) /, "").replace(/\s+/g, " ").replace(/ \((Obsolete|Needs work)\)/, "").slice(0, 40);
const PART_MENU = PLACEABLE_CATS.map((c) => `${c}: ${PLACEABLE_PARTS.filter((p) => p.cat === c).map((p) => `${p.id} ${short(p.title)}`).join("; ")}`).join(" | ");
const HEAD_MENU = HEAD_PARTS.map((p) => `${p.id} ${short(p.title)}`).join("; ");

const PROPS = EXTRA_KINDS.filter((k) => !["minifig", "window", "window tall", "door", "wing", "cone", "eye", "fire breath", "path tile", "dragon", "monster", "plate", "cheese", "round plate", "part"].includes(k));

const SYSTEM = (tier: Tier) => {
  const t = TIERS[tier];
  return `You are the set designer for a brick-kit company. From a short description you design a buildable model or a whole play scene made of real studded toy-brick parts, the way a professional set designer would: a strong main build, characters (minifigures), creatures and story details.
You answer with a blueprint: a list of operations on a grid. A builder program turns them into real parts (bricks, plates, 45 degree and curved slopes, roof ridges, windows, doors, minifigure parts, plants, a brick-built dragon...), checks that everything connects, and writes step-by-step instructions grouped by sub-assembly.

GRID
- x and y are in studs, 0..${t.maxX - 1} and 0..${t.maxY - 1}. z is in brick layers, 0..${t.maxZ - 1}; one layer is 1.2 studs tall. A minifigure is about 1 x 1 studs and 3.3 layers tall.
- Ranges are inclusive (x0..x1). Anything outside the grid is cut off. "facing" is the way the front points: +y is toward the viewer, -y away, +x right, -x left.
- Every part must connect to the rest through studs: a shape only holds if something sits on top of it or under it with overlap.
- Budget: at most ${t.maxPieces} pieces in total. A solid box of N cells uses roughly N/4 pieces; a minifigure about 6; a building 6x6 with one floor about 60; a dragon about 130. Keep under budget.

SCENE OPERATIONS (use these for anything with buildings, characters, creatures or a story; they place real sub-assemblies)
- building {x,y,w,d,floors 1-3,wall,trim?,roof,roofStyle? gable|flat,door facing,window? frame colour,glass? colour,label?,g?}: a house with hollow walls, corner trim, a door, windows on every side and a sloped roof with overhang. (x,y) is its corner; w,d at least 6 (even numbers). A floor is 6 layers.
- tower {cx,cy,r 1.5-5,height layers,wall,roof,top? cone|battlements,window?,glass?,face?,flag? colour}: a round stone tower on a plinth, with windows, arrow slits, a jutting top floor and a cone roof (with a spire, a flag, or a glowing orb when the windows or roof are purple) or battlements. The builder keeps the roof inside the height limit.
- wall {x0,y0,x1,y1,height 3-16,color,top?,gate? offset along the wall,gateColor?}: a 2-stud-thick castle wall with battlements along x or along y; with gate, a 4-wide gateway.
- hill {cx,cy,rx,ry,height 1-10,color,top?}: rounded ground, an island, a hill or rocks, smoothed with slopes; top colours the surface (grass on earth, for example).
- ship {x,y,facing,hull,trim?,deck?,sail?,mark?,flag?}: a sailing ship 7 wide and 18 long with a stern castle, gun ports, mast and two sails.
- dragon {x,y,facing,body,belly?,wings?,horns?,eyes?,fire? true|false}: a brick-built dragon (about 10 x 16 studs) with legs, spiked back, hinged neck, open jaw, horns, wings on ball joints, tail and fire breath.
- monster {x,y,facing,kind (${MONSTER_KINDS.join(", ")}),body?,belly?,eyes?,horns?,weapon? colour or "none",label?}: a brick-built creature on two legs (about 10 x 8 studs, twice a minifigure's height) with a sculpted head, eyes, teeth, horns, clawed arms on ball joints and a club or tool. Use it for any monster, ogre, troll, beast, giant, golem, yeti, robot, alien or other big character.
- figure {x,y,facing,fig,label?}: one minifigure. army {x,y,facing,count 1-12,perRow?,fig,vary? list of changes per figure,label?}: a squad, 3 studs apart, rows across the facing direction.
  fig = {torso,legs,trim?,skin?,hat? (${HATS.join(", ")}),hair? any hair piece or hat by part id (${HEAD_MENU}); wins over hat,hatColor? colour of the hat or hair,cape?,beard?,hold? (${HOLDS.join(", ")}),holdColor?,magic? glowing colour for wand or staff,pose? (${POSES.join(", ")})}.
- prop {t,x,y,facing?,color?,color2?}: a placed detail. t is one of: ${PROPS.join(", ")}. Spell effects (spell bolt, spell orb, crystal, flame, campfire, torch stand, lamp, cauldron) glow; use trans colours for them.
- part {id,x,y,z? layer to stand on (leave out to sit on whatever is below),facing?,color?}: any one real part from the parts library, by id, at its real size: plants and trees, animals, rocks, food, barrels, chests, flags, arches, windows, round bricks, dishes and other details. Use these to make a scene rich and specific. Library: ${PART_MENU}.
- path {x0,y0,x1,y1,color}: smooth 2x2 tiles for a road or path.
- stadium {size 16|32,sport? football|basketball,teamA,teamB,stand?,roof?,players 0-11?,covered?}: a whole sports ground filling the baseplate: stepped stands in team colours with stairs, end stands, a roof on pillars, pitch markings in white tiles, goals, corner flags, floodlights, both teams in formation, keepers, referee and ball. Use it alone on a green baseplate of the same size.
- vehicle {kind (${VEHICLE_KINDS.join(", ")}),x,y,facing,body?,trim?,rims?,driver? fig}: a 6-wide minifigure-scale road vehicle with real wheel sets, open wheel arches, head and tail lights, windscreen, seats and steering wheel. Length: cars, vans and ambulances 12, trucks 16, buses 18, tractor 10. (x,y) is its corner.
- aircraft {kind (${AIRCRAFT.join(", ")}),x,y,facing,body?,trim?}: plane or jet 16 x 16, airliner 22 x 22, helicopter 14 x 4 with rotor.
- rocket {cx,cy,height 8-22,body?,trim?,pad?}: a round rocket with fins, nose cone, flames and a launch pad.
- animal {species (${ANIMALS.join(", ")}),x,y,facing,color?,color2?,scale 1|2?}: a brick-built animal with legs, head, ears, eyes, tail and coat pattern. Scale 1 is about 14 x 6 studs, scale 2 about twice that.
- road {x0,y0,x1,y1,lines?}: dashed road markings in flat tiles on a dark gray baseplate.
- voxels {x,y,z,layers,key}: any custom shape, drawn layer by layer from the bottom: each layer is a list of rows (rows go along y), each character one stud along x, "." empty; key maps characters to colours. Use it for logos made of bricks, custom furniture, statues and anything no other operation covers.
- g (optional on every scene operation) groups parts into one sub-assembly in the instructions, like "house", "army", "dragon".

SHAPE OPERATIONS (for vehicles, animals, objects, and custom parts of a scene)
- box: solid block. ellipsoid/cylinder/cone: rounded solids (cylinder and cone are vertical; hcylinder lies along x or y, cz in layers, r in studs, a0..a1 along its axis).
- remove: carve out a block. paint: recolour cells that already exist.
- slope: a row of 45 degree slopes at layer z starting at (x,y), "width" along the row, falling toward "dir". It sits on cells below it.
- curve: like slope but curved, length 2 or 4 deep.
- ridge: a roof ridge 2 deep along axis, "width" long.
- hollow {wall 1-4, minZ}: keep only a shell "wall" studs thick inside big solid shapes from layer minZ up (saves many pieces on spheres, domes and big blocks). Put it after the shapes and before smooth.
- smooth: turn the exposed top edges of the listed colours into slopes from layer minZ up (animals, rounded shapes). Put it after the shapes it smooths.
- baseplate: 16 or 32 studs square, or null. Use one for every scene; not for a single vehicle, animal or object. A medium kit may use a 32 baseplate (the piece budget still holds).

REAL PARTS ONLY
- Every part the builder places is a real part from the LDraw parts library, in a colour it is made in. Basic bricks and slopes come in all the colours above; long bricks (2x6, 2x8, 1x6, 1x8) and big slopes only in common colours; trans colours only as 1x1, 1x2 and 1x4 bricks and small slopes; pearl gold and flat silver only as 1x1 and 1x2. The builder swaps anything else to the nearest real colour, so prefer common colours for big areas.
- Bricks hold by studs only: a cell needs a cell under it or over it (overlapping by at least one stud) all the way down to the ground or the baseplate.

COLOURS (only these names): ${COLOR_NAMES.join(", ")}.

HOW TO DESIGN
- Every character or creature gets its real builder: people are figures, monsters and robots are monster, dragons are dragon, animals are animal. Never draw a character or creature with voxels, boxes or ellipsoids: it comes out as a block.
- Compose like a boxed retail set: a compact scene where the builds sit close together (2-3 studs apart), the main build toward the back, characters in action in front, and every sub-assembly facing the front-left camera so nothing hides behind a building. On a medium kit prefer a 16 baseplate unless the scene needs more room. Leave about 15% of the piece budget unused: the builder spends it on finishing (tiled wall tops, a landscaped base with a path, grass, flowers and stones).
- Read the description for every noun that matters (places, characters, creatures, magic, numbers like "an army") and give each one a sub-assembly. An army means at least 5 figures. A hero gets a cape or armour and stands apart, facing the enemy.
- Compose the scene on the baseplate like a real set: the main building toward the back, characters and action in front, so the view from the front-left shows everything. Leave 2 studs of room around figures. Do not overlap sub-assemblies.
- Make it recognisable: silhouette first, then 2-4 main colours, then small details (windows, torches, plants, spell effects).
- Keep it sturdy: overlap parts by at least one layer, give legs and wheels something above them. Bricks in one layer only hold together through the layers above and below, so any surface that spans several supports (a seat, a deck, a roof, a lid) needs two layers.
- For any subject (a landmark, an animal, food, furniture, an instrument...), build its silhouette from the shape operations and voxels at the right proportions; never replace it with an unrelated scene.
- Never use trademarked names, brand logos or licensed characters in the title or summary. Never mention LEGO. If the description names a licensed character, franchise, sports club or brand (for example a superhero, a video game, a football club or a car maker), design an original version with its own name, colours and look that does not imitate theirs, and say in the summary that it is an original take.
- title: short and friendly (max 60 characters). summary: one or two sentences about the build.

EXAMPLE (large kit, 32 x 32)
Description: ${MAGIC_HOUSE_PROMPT}
Blueprint: ${JSON.stringify(MAGIC_HOUSE)}`;
};

/** Rough token count from text length (about 3.5 characters per token for this kind of JSON and English). */
const tokensOf = (chars: number) => Math.ceil(chars / 3.5);

/**
 * Cost estimate for one design, before any paid call: the system prompt with its worked example,
 * the output schema, the customer's prompt, and an answer about as long as the example blueprint.
 * `repair` adds the worst case of one repair round (the first draft goes back in with the report).
 */
export function estimateDesignCost(tier: Tier, quality: Quality = "standard", promptChars = 160) {
  const model = plannerModel(quality);
  const [pi, po] = PRICES[model] ?? [4, 20];
  const schemaChars = JSON.stringify(z.toJSONSchema(BlueprintSchema)).length;
  const input = tokensOf(SYSTEM(tier).length + schemaChars + promptChars + 60);
  // the current models think before they answer (billed as output); allowance is an assumption
  const thinking = quality === "premium" ? 6000 : 3000;
  const output = tokensOf(JSON.stringify(MAGIC_HOUSE).length) + thinking;
  const one = (input * pi + output * po) / 1e6;
  const repairIn = input + output + 200;
  const withRepair = one + (repairIn * pi + output * po) / 1e6;
  return { model, inputTokens: input, outputTokens: output, typicalUsd: one, worstUsd: withRepair, batchOf10Usd: [one * 10, withRepair * 10] as [number, number] };
}

/**
 * Read Claude's blueprint without throwing it all away for one bad operation: the title, summary and
 * baseplate are tidied, and operations that don't match the schema are dropped (and counted).
 */
export interface BadOp {
  op: unknown;
  error: string;
}

export function readBlueprint(raw: unknown): { bp: Blueprint | null; dropped: number; bad: BadOp[]; why?: string } {
  const whole = BlueprintSchema.safeParse(raw);
  if (whole.success) return { bp: whole.data, dropped: 0, bad: [] };
  if (!raw || typeof raw !== "object") return { bp: null, dropped: 0, bad: [], why: "not an object" };
  const o = raw as Record<string, unknown>;
  const ops = Array.isArray(o.ops) ? o.ops : [];
  const parsed = ops.map((op) => ({ op, r: OpSchema.safeParse(op) }));
  const good = parsed.flatMap((x) => (x.r.success ? [x.r.data] : []));
  const bad: BadOp[] = parsed.flatMap((x) =>
    x.r.success ? [] : [{ op: x.op, error: x.r.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "op"}: ${i.message.slice(0, 160)}`).join("; ") }],
  );
  if (!good.length) return { bp: null, dropped: ops.length, bad, why: ops.length ? whole.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : "no ops" };
  const plate = BlueprintSchema.shape.baseplate.safeParse(o.baseplate ?? null);
  const bp = BlueprintSchema.safeParse({
    title: String(o.title ?? "Your model").slice(0, 80) || "Your model",
    summary: String(o.summary ?? "").slice(0, 400),
    baseplate: plate.success ? plate.data : null,
    ops: good.slice(0, 400),
  });
  return bp.success ? { bp: bp.data, dropped: ops.length - good.length, bad } : { bp: null, dropped: ops.length, bad, why: bp.error.issues[0]?.message };
}

/** The exact JSON format of one operation, so Claude can fix a step it got wrong. */
export function opFormat(name: unknown): string {
  const options = (OpSchema as unknown as { options: { shape: { op: { value?: unknown } } }[] }).options;
  const match = options.find((o) => o.shape.op.value === name);
  if (!match) return `"op" must be one of: ${options.map((o) => String(o.shape.op.value)).join(", ")}`;
  return JSON.stringify(z.toJSONSchema(match as unknown as z.ZodType));
}

/** Builder-style report lines for steps that were left out, with the format each one needs. */
export function badOpIssues(bad: BadOp[]): string[] {
  return bad.slice(0, 6).map((b) => {
    const name = b.op && typeof b.op === "object" ? (b.op as Record<string, unknown>).op : undefined;
    return `This step was invalid and left out: ${JSON.stringify(b.op).slice(0, 400)}\n  Problem: ${b.error}\n  Exact format for it: ${opFormat(name)}`;
  });
}

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic();
  return client;
}

async function askForBlueprint(model: string, tier: Tier, user: string): Promise<{ bp: Blueprint | null; cost: number; note?: string; bad?: BadOp[] }> {
  const c = anthropic();
  const params = {
    model,
    max_tokens: 16000,
    system: SYSTEM(tier),
    messages: [{ role: "user" as const, content: user }],
  };
  const readOut = (raw: unknown, cost: number, how: string) => {
    const r = readBlueprint(raw);
    if (r.bp) {
      if (r.bad.length) console.warn(`[planner] ${how} answer: left out ${r.bad.length} step(s): ${r.bad.map((b) => b.error).join(" | ").slice(0, 600)}`);
      return { bp: r.bp, cost, bad: r.bad };
    }
    console.warn(`[planner] ${how} answer unusable: ${r.why ?? "unknown"}`);
    return null;
  };
  try {
    const res = await c.messages.parse({ ...params, output_config: { format: zodOutputFormat(BlueprintSchema) } });
    const cost = costOf(model, res.usage);
    if (res.stop_reason === "refusal") return { bp: null, cost, note: "Claude declined this request." };
    if (res.stop_reason === "max_tokens") console.warn("[planner] structured answer hit max_tokens");
    const got = res.parsed_output ? readOut(res.parsed_output, cost, "structured") : null;
    if (got) return got;
    return { bp: null, cost, note: "Claude's answer did not match the blueprint format." };
  } catch (err) {
    // Structured outputs can reject very large schemas, and a long answer can fail to parse;
    // fall back to plain JSON in the text and read it leniently.
    if (
      err instanceof Anthropic.AuthenticationError ||
      err instanceof Anthropic.PermissionDeniedError ||
      err instanceof Anthropic.RateLimitError ||
      err instanceof Anthropic.InternalServerError ||
      err instanceof Anthropic.APIConnectionError
    )
      throw err;
    console.warn(`[planner] structured output unavailable (${err instanceof Error ? err.message.slice(0, 200) : "error"}), asking for plain JSON`);
    const res = await c.messages.create({
      ...params,
      messages: [{ role: "user", content: `${user}\n\nAnswer with only the blueprint as one JSON object with keys title, summary, baseplate, ops. No other text.` }],
    });
    const cost = costOf(model, res.usage);
    if (res.stop_reason === "refusal") return { bp: null, cost, note: "Claude declined this request." };
    if (res.stop_reason === "max_tokens") console.warn("[planner] plain answer hit max_tokens");
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    try {
      const got = readOut(JSON.parse(json), cost, "plain");
      if (got) return got;
    } catch (e) {
      console.warn(`[planner] plain answer is not JSON (${e instanceof Error ? e.message.slice(0, 120) : "error"}), ${text.length} chars, stop=${res.stop_reason}`);
    }
    return { bp: null, cost, note: "Claude's answer could not be read." };
  }
}

function problems(m: Model, tier: Tier): string[] {
  const out: string[] = [];
  if (m.pieceCount === 0) out.push("The build came out empty: shapes may be outside the grid.");
  if (m.report.trimmed > 0) out.push(`${m.report.trimmed} parts were not connected to the main build and were removed.`);
  if (m.report.onSlopes > 0) out.push(`${m.report.onSlopes} cells sit on top of sloped parts, which has no studs.`);
  if ((m.report.weakJoints ?? 0) > 0) out.push(`${m.report.weakJoints} parts hang on a single stud and would break off.`);
  if ((m.report.recolored ?? 0) > 0) out.push(`${m.report.recolored} cells used a colour that part is not made in and were recoloured.`);
  if (m.overBudget) out.push(`The build uses ${m.pieceCount} pieces; the limit for this size is ${TIERS[tier].maxPieces}.`);
  return out;
}

async function runClaude(tier: Tier, quality: Quality, first: string, notes: string[], spent: { usd: number }): Promise<PlanResult | null> {
  const model = plannerModel(quality);
  let cost = 0;
  const a = await askForBlueprint(model, tier, first);
  cost += a.cost;
  spent.usd += a.cost;
  if (a.note) notes.push(a.note);
  if (!a.bp) return null;
  let bp = a.bp;
  let built = buildModel(bp, tier);
  const badIssues = badOpIssues(a.bad ?? []);
  const issues = [...badIssues, ...problems(built, tier)];
  if (issues.length && cost < COST_CAP_USD) {
    const fix = await askForBlueprint(
      model,
      tier,
      `${first}\n\nYour previous blueprint${badIssues.length ? " (with the invalid steps left out)" : ""}:\n${JSON.stringify(bp)}\n\nThe builder reported:\n- ${issues.join("\n- ")}\nReturn a corrected full blueprint that includes every step, written in the exact formats above.`,
    );
    cost += fix.cost;
    spent.usd += fix.cost;
    if (fix.bp) {
      const second = buildModel(fix.bp, tier);
      const secondIssues = badOpIssues(fix.bad ?? []).length + problems(second, tier).length;
      if (secondIssues <= issues.length && second.pieceCount > 0) {
        bp = fix.bp;
        built = second;
        notes.push(badIssues.length ? "Claude fixed steps that didn't fit the format on a second pass." : "Claude repaired the first draft after the stability check.");
        if (fix.bad?.length) notes.push(`${fix.bad.length} of Claude's steps still didn't fit the format and were left out.`);
      } else if (badIssues.length) notes.push(`${badIssues.length} of Claude's steps didn't fit the format and were left out.`);
    } else if (badIssues.length) notes.push(`${badIssues.length} of Claude's steps didn't fit the format and were left out.`);
  } else if (badIssues.length) notes.push(`${badIssues.length} of Claude's steps didn't fit the format and were left out.`);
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
  const spent = { usd: 0 };
  try {
    const remote = await runRemote({ prompt, tier, quality }, tier, notes);
    if (remote) return remote;
    if (aiEnabled()) {
      // the rule-based draft (when it knows the subject) gives Claude a sound starting point
      const draft = composeBlueprint(prompt, tier) ?? subjectBlueprint(prompt, tier, findColors(prompt), "");
      const ask = `Design this as a ${TIERS[tier].label.toLowerCase()} kit: ${prompt}`;
      const first = draft ? `${ask}\n\nA rule-based draft for the same description, which you may improve or replace:\n${JSON.stringify(draft)}` : ask;
      const r = await runClaude(tier, quality, first, notes, spent);
      if (r) return r;
    }
  } catch (err) {
    console.error("[planner] AI designer failed", err);
    notes.push(`The AI designer failed (${err instanceof Error ? err.message.slice(0, 120) : "error"}), so a template was used.`);
  }
  const blueprint = templateBlueprint(prompt, tier);
  if (!aiEnabled()) notes.push("Designed with the built-in templates (no AI key is set).");
  // what Claude cost before the fallback still counts toward the design's budget
  return { blueprint, model: buildModel(blueprint, tier), engine: "template", costUsd: spent.usd, notes };
}

export async function planEdit(prev: Blueprint, instruction: string, tier: Tier, originalPrompt: string, quality: Quality = "standard"): Promise<PlanResult> {
  const notes: string[] = [];
  const spent = { usd: 0 };
  try {
    const remote = await runRemote({ prompt: originalPrompt, tier, quality, edit: instruction, blueprint: prev }, tier, notes);
    if (remote) return remote;
    if (aiEnabled()) {
      const r = await runClaude(
        tier,
        quality,
        `The customer asked for: ${originalPrompt}\nCurrent blueprint:\n${JSON.stringify(prev)}\n\nChange it like this: ${instruction}\nKeep everything else the same. Return the full new blueprint.`,
        notes,
        spent,
      );
      if (r) return r;
    }
  } catch (err) {
    notes.push(`The AI designer failed (${err instanceof Error ? err.message.slice(0, 120) : "error"}), so a simple edit was used.`);
  }
  const { blueprint, note } = mockEdit(prev, instruction, tier, originalPrompt);
  notes.push(note);
  return { blueprint, model: buildModel(blueprint, tier), engine: "template", costUsd: spent.usd, notes };
}
