/**
 * Design service: start a design or an edit, run the job, and read designs back.
 * Jobs run right after the request (Next's after()), and a cron sweep picks up anything left queued.
 */
import { after } from "next/server";
import { ephemeralStore, limits } from "./config";
import { describeFigure, figureBlueprint, FigureSpecSchema, FIGURE_NOTE } from "./figure";
import { buildModel } from "./engine/build";
import { licensedIn } from "./engine/subjects";
import { TIERS, type Tier } from "./engine/blueprint";
import { partsList } from "./engine/build";
import { COST_CAP_USD, planDesign, planEdit } from "./engine/planner";
import { moderatePrompt } from "./moderation";
import { setBySlug } from "./shop";
import { templateBlueprint } from "./engine/templates";
import { getStore, type DesignRow, type Quality, type VersionRow } from "./store";

export class DesignError extends Error {
  constructor(message: string, public status = 400, public code = "bad_request") {
    super(message);
  }
}

export interface Actor {
  userId: string | null;
  guestId: string | null;
  isAdmin?: boolean;
}

const dayAgo = () => new Date(Date.now() - 24 * 3600 * 1000).toISOString();

async function checkPrompt(text: string, actor: Actor, designId: string | null) {
  const m = moderatePrompt(text);
  if (!m.ok) {
    await getStore().logModeration({ user_id: actor.userId, guest_id: actor.guestId, prompt: text.slice(0, 500), category: m.category ?? "other", reason: (m.reason ?? "") + (designId ? ` (design ${designId})` : "") });
    throw new DesignError(m.reason ?? "We can't make that one.", 422, "blocked");
  }
}

export async function startDesign(input: { prompt: string; tier?: Tier; quality?: Quality; source?: DesignRow["source"] }, actor: Actor) {
  const prompt = input.prompt.trim();
  const tier: Tier = input.tier && input.tier in TIERS ? input.tier : "medium";
  const quality: Quality = input.quality === "premium" ? "premium" : "standard";
  await checkPrompt(prompt, actor, null);
  const store = getStore();
  if (!actor.isAdmin) {
    const used = await store.countDesignsSince({ ownerId: actor.userId, guestId: actor.guestId }, dayAgo());
    const max = actor.userId ? limits.userPerDay : limits.guestPerDay;
    if (used >= max)
      throw new DesignError(
        actor.userId ? `You've made ${max} designs today, which is the daily limit. Try again tomorrow.` : `Guests can make ${max} designs a day. Sign in for more.`,
        429,
        "rate_limited",
      );
  }
  const design = await store.createDesign({
    owner_id: actor.userId,
    guest_id: actor.userId ? null : actor.guestId,
    prompt,
    title: prompt.slice(0, 60),
    tier,
    quality,
    status: "queued",
    current_version: 0,
    visibility: "private",
    cost_usd: 0,
    error: null,
    source: input.source ?? "web",
  });
  const job = await store.createJob({ kind: "design", design_id: design.id, payload: {} });
  if (ephemeralStore()) {
    // No shared database: finish the design in this request so the answer can carry it.
    await runJob(job.id);
    return (await store.getDesign(design.id)) ?? design;
  }
  schedule(job.id);
  return design;
}

/**
 * "Your figure": saves a figure from the figure builder as a ready one-figure design (no AI call, no
 * queue), so the normal studio, checkout and staff review take it from there. The full look is kept
 * as a note on the version. A photo never reaches the server: the page matches colours in the browser.
 */
export async function startFigure(raw: unknown, actor: Actor, opts: { catalog?: boolean } = {}) {
  const parsed = FigureSpecSchema.safeParse(raw);
  if (!parsed.success) throw new DesignError("Some of the figure's details are missing.", 422, "invalid");
  const spec = parsed.data;
  await checkPrompt(`A figure called ${spec.name}`, actor, null);
  const licensed = licensedIn(spec.name).filter((w) => !["lego", "minifigure", "mini figure", "minifig"].includes(w));
  if (licensed.length) throw new DesignError(`"${licensed[0]}" is a licensed name, so we can't print it. Give your figure its own name.`, 422, "character");
  const store = getStore();
  // ready-made shop characters cost nothing to make, so they don't count toward the daily design limit
  if (!actor.isAdmin && !opts.catalog) {
    const used = await store.countDesignsSince({ ownerId: actor.userId, guestId: actor.guestId }, dayAgo());
    const max = actor.userId ? limits.userPerDay : limits.guestPerDay;
    if (used >= max) throw new DesignError(`You've reached today's limit of ${max} designs. Try again tomorrow.`, 429, "rate_limited");
  }
  const blueprint = figureBlueprint(spec);
  const model = buildModel(blueprint, "small");
  const design = await store.createDesign({
    owner_id: actor.userId,
    guest_id: actor.userId ? null : actor.guestId,
    prompt: `Custom figure: ${describeFigure(spec)}`.slice(0, 500),
    title: blueprint.title,
    tier: "small",
    quality: "standard",
    status: "running",
    current_version: 0,
    visibility: "private",
    cost_usd: 0,
    error: null,
    source: "web",
  });
  await store.addVersion({
    design_id: design.id,
    version: 1,
    instruction: null,
    blueprint,
    model,
    piece_count: model.pieceCount,
    engine: "figure",
    notes: [`${FIGURE_NOTE}${JSON.stringify(spec)}`],
    cost_usd: 0,
  });
  return (await store.updateDesign(design.id, { status: "ready", current_version: 1 })) ?? design;
}

/**
 * A ready-made shop set: built by the free template designer from the set's own sentence (the same
 * way its shop picture was made), saved as a ready design so the normal checkout and staff review
 * take it from there. No AI call, so it doesn't count toward the daily design limit.
 */
export async function startCatalogSet(slug: string, actor: Actor) {
  const set = setBySlug(slug);
  if (!set) throw new DesignError("That set isn't in the shop.", 404, "not_found");
  const blueprint = templateBlueprint(set.prompt, set.tier);
  const model = buildModel(blueprint, set.tier);
  const store = getStore();
  const design = await store.createDesign({
    owner_id: actor.userId,
    guest_id: actor.userId ? null : actor.guestId,
    prompt: set.prompt,
    title: set.name,
    tier: set.tier,
    quality: "standard",
    status: "running",
    current_version: 0,
    visibility: "private",
    cost_usd: 0,
    error: null,
    source: "web",
  });
  await store.addVersion({ design_id: design.id, version: 1, instruction: null, blueprint, model, piece_count: model.pieceCount, engine: "template", notes: [`shop-set:${set.slug}`], cost_usd: 0 });
  return (await store.updateDesign(design.id, { status: "ready", current_version: 1 })) ?? design;
}

export async function startEdit(design: DesignRow, instruction: string, actor: Actor) {
  const text = instruction.trim();
  if (!text) throw new DesignError("Say what to change.");
  if (design.status === "queued" || design.status === "running") throw new DesignError("The design is still being worked on. Try again in a moment.", 409, "busy");
  if (design.current_version >= limits.editsPerDesign + 1 && !actor.isAdmin) throw new DesignError("This design has reached its edit limit. Start a new design to keep going.", 429, "rate_limited");
  if (Number(design.cost_usd) >= COST_CAP_USD) throw new DesignError("This design has used its AI budget. Start a new design to keep going.", 429, "budget");
  await checkPrompt(text, actor, design.id);
  const store = getStore();
  await store.updateDesign(design.id, { status: "queued", error: null });
  const job = await store.createJob({ kind: "edit", design_id: design.id, payload: { instruction: text, version: design.current_version } });
  schedule(job.id);
  return job;
}

function schedule(jobId: string) {
  try {
    after(() => runJob(jobId));
  } catch {
    // Outside a request (scripts, tests): run now.
    void runJob(jobId);
  }
}

export async function runJob(jobId: string) {
  const store = getStore();
  const job = await store.claimJob(jobId);
  if (!job) return;
  const design = await store.getDesign(job.design_id);
  if (!design) return store.updateJob(job.id, { status: "failed", error: "design missing", finished_at: new Date().toISOString() });
  await store.updateDesign(design.id, { status: "running" });
  try {
    let result;
    if (job.kind === "edit") {
      const prev = await store.getVersion(design.id, job.payload.version ?? design.current_version);
      if (!prev) throw new Error("previous version missing");
      result = await planEdit(prev.blueprint, job.payload.instruction ?? "", design.tier, design.prompt, design.quality);
    } else {
      result = await planDesign(design.prompt, design.tier, design.quality);
    }
    if (result.model.pieceCount === 0) throw new Error("The design came out empty.");
    const version = design.current_version + 1;
    await store.addVersion({
      design_id: design.id,
      version,
      instruction: job.kind === "edit" ? job.payload.instruction ?? null : null,
      blueprint: result.blueprint,
      model: result.model,
      piece_count: result.model.pieceCount,
      engine: result.engine,
      notes: result.notes,
      cost_usd: result.costUsd,
    });
    await store.updateDesign(design.id, {
      status: "ready",
      current_version: version,
      title: result.blueprint.title.slice(0, 80),
      cost_usd: Number(design.cost_usd) + result.costUsd,
      error: null,
    });
    await store.updateJob(job.id, { status: "done", finished_at: new Date().toISOString() });
    console.log("[design job]", job.id, `engine=${result.engine} pieces=${result.model.pieceCount} cost=$${result.costUsd.toFixed(5)}`, result.notes.join(" | "));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Design failed";
    console.error("[design job]", job.id, message);
    await store.updateDesign(design.id, { status: design.current_version > 0 ? "ready" : "failed", error: message.slice(0, 300) });
    await store.updateJob(job.id, { status: "failed", error: message.slice(0, 500), finished_at: new Date().toISOString() });
  }
}

/** Run queued jobs that nobody picked up (called by the cron route). */
export async function sweepJobs(limit = 25) {
  const jobs = await getStore().listQueuedJobs(new Date(Date.now() - 20_000).toISOString(), limit);
  for (const j of jobs) await runJob(j.id);
  return jobs.length;
}

/**
 * Called when a design page polls. If its newest job is still queued 20s after it was made
 * (the after() run was lost), run it now instead of waiting for the daily cron sweep.
 * claimJob is atomic, so a double nudge runs the job once.
 */
export async function nudgeDesign(designId: string) {
  const job = await getStore().latestJob(designId);
  if (!job || job.status !== "queued") return;
  if (Date.now() - new Date(job.created_at).getTime() < 20_000) return;
  schedule(job.id);
}

export function canView(d: DesignRow, actor: Actor) {
  if (actor.isAdmin || d.visibility !== "private") return true;
  if (actor.userId && d.owner_id === actor.userId) return true;
  return !d.owner_id && !!actor.guestId && d.guest_id === actor.guestId;
}

export function canEdit(d: DesignRow, actor: Actor) {
  if (actor.isAdmin) return true;
  if (actor.userId && d.owner_id === actor.userId) return true;
  return !d.owner_id && !!actor.guestId && d.guest_id === actor.guestId;
}

/** The public shape of a design for pages and the API. */
export function presentDesign(d: DesignRow, v: VersionRow | null, opts: { withModel?: boolean } = {}) {
  return {
    id: d.id,
    title: d.title,
    prompt: d.prompt,
    tier: d.tier,
    status: d.status,
    error: d.error,
    version: d.current_version,
    visibility: d.visibility,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
    pieceCount: v?.piece_count ?? null,
    summary: v?.blueprint.summary ?? null,
    notes: v?.notes ?? [],
    engine: v?.engine ?? null,
    stability: v?.model.report ?? null,
    dims: v?.model.dims ?? null,
    steps: v?.model.steps.length ?? null,
    overBudget: v?.model.overBudget ?? false,
    ...(opts.withModel && v ? { model: v.model, parts: partsList(v.model) } : {}),
  };
}

export async function loadDesign(id: string, version?: number) {
  const store = getStore();
  const d = await store.getDesign(id);
  if (!d) return null;
  const v = d.current_version > 0 ? await store.getVersion(id, version && version <= d.current_version ? version : d.current_version) : null;
  return { design: d, version: v };
}
