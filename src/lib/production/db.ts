/**
 * Operations data: production checklist ticks, stock, draft supplier orders, parcels.
 * Supabase when the secret key is set (staff-only tables, see supabase/migrations/*_ops.sql);
 * in demo mode it lives in memory and resets.
 */
import { demoMode } from "../config";
import { ELEC, type ElecId } from "../life/catalog";
import type { BoardRecord, KitIdentity } from "../kit";
import { supabaseAdmin } from "../store/supabase";

export interface StepRow { order_id: string; key: string; done_by: string; done_at: string; note: string | null }
export interface StockRow { module_id: string; on_hand: number; reserved: number; reorder_at: number; updated_at: string }
export type PoStatus = "draft" | "approved" | "sent" | "received" | "cancelled";
export interface PoLine { sku: string; name: string; qty: number; unit_usd: number; color?: string; note?: string }
export interface PoRow {
  id: string;
  number: string;
  supplier: string;
  kind: "bricks" | "electronics";
  status: PoStatus;
  lines: PoLine[];
  total_usd: number;
  order_ids: string[];
  note: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}
export interface ParcelRow { order_id: string; weight_g: number | null; box: string | null; carrier: string | null; tracking: string | null; updated_at: string }

export interface JobRow { order_id: string; identity: KitIdentity | null; fw_sha: string | null; created_by: string; created_at: string; updated_at: string }

const mem = {
  jobs: new Map<string, JobRow>(),
  boards: new Map<string, BoardRecord>(),
  steps: new Map<string, StepRow>(),
  stock: new Map<string, StockRow>(),
  pos: new Map<string, PoRow>(),
  parcels: new Map<string, ParcelRow>(),
};
const now = () => new Date().toISOString();
const db = () => supabaseAdmin();

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Database error: ${res.error.message}`);
  return res.data;
}

// ---- checklist ----
export async function listSteps(orderIds: string[]): Promise<StepRow[]> {
  if (!orderIds.length) return [];
  if (demoMode()) return [...mem.steps.values()].filter((s) => orderIds.includes(s.order_id));
  return must(await db().from("production_steps").select().in("order_id", orderIds)) ?? [];
}

export async function setStep(orderId: string, key: string, done: boolean, by: string, note?: string) {
  if (demoMode()) {
    const k = `${orderId}|${key}`;
    if (done) mem.steps.set(k, { order_id: orderId, key, done_by: by, done_at: now(), note: note ?? null });
    else mem.steps.delete(k);
    return;
  }
  if (done) must(await db().from("production_steps").upsert({ order_id: orderId, key, done_by: by, done_at: now(), note: note ?? null }));
  else must(await db().from("production_steps").delete().eq("order_id", orderId).eq("key", key));
}

// ---- stock ----
export async function listStock(): Promise<StockRow[]> {
  const ids = Object.keys(ELEC) as ElecId[];
  let rows: StockRow[];
  if (demoMode()) rows = [...mem.stock.values()];
  else rows = must(await db().from("elec_stock").select()) ?? [];
  const by = new Map(rows.map((r) => [r.module_id, r]));
  return ids.map((id) => by.get(id) ?? { module_id: id, on_hand: 0, reserved: 0, reorder_at: 20, updated_at: now() });
}

/** Add to on-hand and/or reserved for many parts at once; logs every move. */
export async function moveStock(moves: { id: string; onHand?: number; reserved?: number }[], reason: string, by: string, ref: { orderId?: string; poId?: string } = {}) {
  const cur = new Map((await listStock()).map((r) => [r.module_id, r]));
  const out: StockRow[] = [];
  for (const m of moves) {
    const r = cur.get(m.id);
    if (!r) continue;
    const next = { ...r, on_hand: r.on_hand + (m.onHand ?? 0), reserved: Math.max(0, r.reserved + (m.reserved ?? 0)), updated_at: now() };
    cur.set(m.id, next);
    out.push(next);
  }
  if (!out.length) return;
  if (demoMode()) {
    for (const r of out) mem.stock.set(r.module_id, r);
    return;
  }
  must(await db().from("elec_stock").upsert(out));
  must(await db().from("stock_moves").insert(moves.map((m) => ({ module_id: m.id, on_hand_delta: m.onHand ?? 0, reserved_delta: m.reserved ?? 0, reason, actor: by, order_id: ref.orderId ?? null, po_id: ref.poId ?? null }))));
}

export async function setReorderAt(id: string, reorderAt: number) {
  const r = (await listStock()).find((x) => x.module_id === id);
  if (!r) return;
  const next = { ...r, reorder_at: Math.max(0, reorderAt), updated_at: now() };
  if (demoMode()) mem.stock.set(id, next);
  else must(await db().from("elec_stock").upsert(next));
}

// ---- purchase orders (drafts; nothing is ever sent from here) ----
export async function listPos(): Promise<PoRow[]> {
  if (demoMode()) return [...mem.pos.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return must(await db().from("purchase_orders").select().order("created_at", { ascending: false }).limit(200)) ?? [];
}

export async function getPo(id: string): Promise<PoRow | null> {
  if (demoMode()) return mem.pos.get(id) ?? null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return must(await db().from("purchase_orders").select().eq("id", id).maybeSingle());
}

export async function createPo(p: Omit<PoRow, "id" | "number" | "created_at" | "updated_at">): Promise<PoRow> {
  const number = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  if (demoMode()) {
    const row: PoRow = { ...p, id: crypto.randomUUID(), number, created_at: now(), updated_at: now() };
    mem.pos.set(row.id, row);
    return row;
  }
  const row = must(await db().from("purchase_orders").insert({ ...p, number }).select().single());
  if (!row) throw new Error("Database error: no row returned");
  return row as PoRow;
}

export async function updatePo(id: string, patch: Partial<Pick<PoRow, "status" | "note">>) {
  if (demoMode()) {
    const r = mem.pos.get(id);
    if (r) mem.pos.set(id, { ...r, ...patch, updated_at: now() });
    return;
  }
  must(await db().from("purchase_orders").update({ ...patch, updated_at: now() }).eq("id", id));
}

// ---- parcels ----
export async function getParcel(orderId: string): Promise<ParcelRow | null> {
  if (demoMode()) return mem.parcels.get(orderId) ?? null;
  return must(await db().from("parcels").select().eq("order_id", orderId).maybeSingle());
}

export async function saveParcel(p: Omit<ParcelRow, "updated_at">) {
  const row = { ...p, updated_at: now() };
  if (demoMode()) mem.parcels.set(p.order_id, row);
  else must(await db().from("parcels").upsert(row));
}

// ---- production job (kit identity) and boards ----
export async function getJob(orderId: string): Promise<JobRow | null> {
  if (demoMode()) return mem.jobs.get(orderId) ?? null;
  return must(await db().from("production_jobs").select().eq("order_id", orderId).maybeSingle());
}

export async function saveJob(j: Pick<JobRow, "order_id" | "identity" | "fw_sha" | "created_by">) {
  const row: JobRow = { ...j, created_at: now(), updated_at: now() };
  if (demoMode()) {
    const cur = mem.jobs.get(j.order_id);
    mem.jobs.set(j.order_id, { ...row, created_at: cur?.created_at ?? row.created_at });
    return;
  }
  must(await db().from("production_jobs").upsert({ order_id: j.order_id, identity: j.identity, fw_sha: j.fw_sha, created_by: j.created_by, updated_at: now() }));
}

export async function listBoards(orderId: string): Promise<BoardRecord[]> {
  if (demoMode()) return [...mem.boards.values()].filter((b) => b.order_id === orderId);
  return must(await db().from("production_boards").select().eq("order_id", orderId)) ?? [];
}

export async function saveBoard(b: BoardRecord) {
  if (demoMode()) mem.boards.set(`${b.order_id}|${b.node_id}`, b);
  else must(await db().from("production_boards").upsert(b));
}
