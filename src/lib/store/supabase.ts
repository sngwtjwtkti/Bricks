/**
 * Supabase store. Runs on the server only, with the secret (service role) key, which bypasses
 * row level security; RLS stays on so the public key can never read other people's data.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Store } from "./types";
import { SUPABASE_URL } from "@/lib/public-keys";

let admin: SupabaseClient | null = null;
export function supabaseAdmin() {
  if (!admin) {
    admin = createClient(SUPABASE_URL, (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Database error: ${res.error.message}`);
  return res.data;
}

function one<T>(res: { data: T | null; error: { message: string } | null }): T {
  const d = must(res);
  if (d === null) throw new Error("Database error: no row returned");
  return d;
}

const VERSION_LIST = "id,design_id,version,instruction,piece_count,engine,notes,cost_usd,created_at";

export function supabaseStore(): Store {
  const db = () => supabaseAdmin();
  return {
    kind: "supabase",
    async createDesign(x) {
      return one(await db().from("designs").insert(x).select().single());
    },
    async getDesign(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      return must(await db().from("designs").select().eq("id", id).maybeSingle());
    },
    async updateDesign(id, patch) {
      return must(await db().from("designs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select().maybeSingle());
    },
    async listDesigns(q) {
      let s = db().from("designs").select().order("created_at", { ascending: false }).limit(q.limit ?? 50);
      if (q.ownerId !== undefined) s = q.ownerId === null ? s.is("owner_id", null) : s.eq("owner_id", q.ownerId);
      if (q.guestId !== undefined) s = q.guestId === null ? s.is("guest_id", null) : s.eq("guest_id", q.guestId);
      if (q.status) s = s.eq("status", q.status);
      if (q.visibility) s = s.eq("visibility", q.visibility);
      return must(await s) ?? [];
    },
    async countDesignsSince(q, since) {
      let s = db().from("designs").select("id", { count: "exact", head: true }).gte("created_at", since);
      if (q.ownerId) s = s.eq("owner_id", q.ownerId);
      else if (q.guestId) s = s.eq("guest_id", q.guestId);
      else return 0;
      const r = await s;
      if (r.error) throw new Error(r.error.message);
      return r.count ?? 0;
    },
    async claimGuestDesigns(guestId, ownerId) {
      const r = must(await db().from("designs").update({ owner_id: ownerId }).eq("guest_id", guestId).is("owner_id", null).select("id"));
      await db().from("orders").update({ user_id: ownerId }).eq("guest_id", guestId).is("user_id", null);
      return r?.length ?? 0;
    },
    async addVersion(v) {
      return one(await db().from("design_versions").insert(v).select().single());
    },
    async getVersion(designId, version) {
      return must(await db().from("design_versions").select().eq("design_id", designId).eq("version", version).maybeSingle());
    },
    async listVersions(designId) {
      return must(await db().from("design_versions").select(VERSION_LIST).eq("design_id", designId).order("version")) ?? [];
    },
    async createJob(j) {
      return one(await db().from("jobs").insert({ ...j, status: "queued" }).select().single());
    },
    async getJob(id) {
      return must(await db().from("jobs").select().eq("id", id).maybeSingle());
    },
    async claimJob(id) {
      const cur = must(await db().from("jobs").select("attempts").eq("id", id).maybeSingle());
      if (!cur) return null;
      return must(
        await db()
          .from("jobs")
          .update({ status: "running", started_at: new Date().toISOString(), attempts: (cur.attempts ?? 0) + 1 })
          .eq("id", id)
          .eq("status", "queued")
          .select()
          .maybeSingle(),
      );
    },
    async updateJob(id, patch) {
      must(await db().from("jobs").update(patch).eq("id", id));
    },
    async listQueuedJobs(olderThan, limit) {
      return must(await db().from("jobs").select().eq("status", "queued").lte("created_at", olderThan).order("created_at").limit(limit)) ?? [];
    },
    async latestJob(designId) {
      return must(await db().from("jobs").select().eq("design_id", designId).order("created_at", { ascending: false }).limit(1).maybeSingle());
    },
    async createOrder(o) {
      return one(await db().from("orders").insert(o).select().single());
    },
    async getOrder(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      return must(await db().from("orders").select().eq("id", id).maybeSingle());
    },
    async getOrderByNumber(number) {
      return must(await db().from("orders").select().eq("number", number).maybeSingle());
    },
    async getOrderByStripeSession(sid) {
      return must(await db().from("orders").select().eq("stripe_session_id", sid).maybeSingle());
    },
    async updateOrder(id, patch) {
      return must(await db().from("orders").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select().maybeSingle());
    },
    async listOrders(q) {
      let s = db().from("orders").select().order("created_at", { ascending: false }).limit(q.limit ?? 100);
      if (q.userId) s = s.eq("user_id", q.userId);
      if (q.guestId) s = s.eq("guest_id", q.guestId);
      if (q.status) s = Array.isArray(q.status) ? s.in("status", q.status) : s.eq("status", q.status);
      return must(await s) ?? [];
    },
    async addOrderEvent(e) {
      must(await db().from("order_events").insert(e));
    },
    async listOrderEvents(orderId) {
      return must(await db().from("order_events").select().eq("order_id", orderId).order("created_at")) ?? [];
    },
    async createApiKey(k) {
      return one(await db().from("api_keys").insert(k).select().single());
    },
    async findApiKey(hash) {
      return must(await db().from("api_keys").select().eq("key_hash", hash).is("revoked_at", null).maybeSingle());
    },
    async listApiKeys(userId) {
      return must(await db().from("api_keys").select().eq("user_id", userId).order("created_at", { ascending: false })) ?? [];
    },
    async revokeApiKey(id, userId) {
      must(await db().from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId));
    },
    async touchApiKey(id, endpoint) {
      await db().from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", id);
      await db().from("api_usage").insert({ key_id: id, endpoint });
    },
    async logModeration(m) {
      must(await db().from("moderation_events").insert(m));
    },
    async listModeration(limit) {
      return must(await db().from("moderation_events").select().order("created_at", { ascending: false }).limit(limit)) ?? [];
    },
    async audit(actor, action, target, data) {
      await db().from("audit_log").insert({ actor, action, target, data: data ?? null });
    },
    async isAdminProfile(userId) {
      const r = await db().from("profiles").select("is_admin").eq("id", userId).maybeSingle();
      return !!r.data?.is_admin;
    },
  };
}
