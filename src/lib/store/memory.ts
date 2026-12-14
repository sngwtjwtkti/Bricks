/**
 * In-memory store for demo mode (no database keys). In development it also saves to .data/store.json
 * so designs survive a restart. On a serverless host, data lasts only as long as one server instance.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ApiKeyRow, DesignRow, JobRow, ModerationRow, OrderEventRow, OrderRow, Store, VersionRow } from "./types";

interface Data {
  designs: DesignRow[];
  versions: VersionRow[];
  jobs: JobRow[];
  orders: OrderRow[];
  events: OrderEventRow[];
  keys: ApiKeyRow[];
  moderation: ModerationRow[];
  audit: { actor: string; action: string; target: string; data: unknown; at: string }[];
}

const FILE = path.join(process.cwd(), ".data", "store.json");
const persist = process.env.NODE_ENV !== "production" && !process.env.VERCEL && process.env.DEMO_PERSIST !== "0";

const g = globalThis as unknown as { __wbStore?: Data; __wbSaveTimer?: NodeJS.Timeout };

function load(): Data {
  if (g.__wbStore) return g.__wbStore;
  let d: Data = { designs: [], versions: [], jobs: [], orders: [], events: [], keys: [], moderation: [], audit: [] };
  if (persist) {
    try {
      d = { ...d, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
    } catch {
      /* first run */
    }
  }
  g.__wbStore = d;
  return d;
}

function save() {
  if (!persist) return;
  clearTimeout(g.__wbSaveTimer);
  g.__wbSaveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(g.__wbStore));
    } catch {
      /* read-only file system */
    }
  }, 200);
}

const now = () => new Date().toISOString();
const clone = <T>(x: T): T => structuredClone(x);
const byNewest = <T extends { created_at: string }>(a: T, b: T) => b.created_at.localeCompare(a.created_at);

export function memoryStore(): Store {
  const d = () => load();
  return {
    kind: "memory",
    async createDesign(x) {
      const row: DesignRow = { ...x, id: randomUUID(), created_at: now(), updated_at: now() };
      d().designs.push(row);
      save();
      return clone(row);
    },
    async getDesign(id) {
      const r = d().designs.find((x) => x.id === id);
      return r ? clone(r) : null;
    },
    async updateDesign(id, patch) {
      const r = d().designs.find((x) => x.id === id);
      if (!r) return null;
      Object.assign(r, patch, { updated_at: now() });
      save();
      return clone(r);
    },
    async listDesigns(q) {
      return d()
        .designs.filter(
          (x) =>
            (q.ownerId === undefined || x.owner_id === q.ownerId) &&
            (q.guestId === undefined || x.guest_id === q.guestId) &&
            (!q.status || x.status === q.status) &&
            (!q.visibility || x.visibility === q.visibility),
        )
        .sort(byNewest)
        .slice(0, q.limit ?? 50)
        .map(clone);
    },
    async countDesignsSince(q, since) {
      return d().designs.filter(
        (x) => x.created_at >= since && ((q.ownerId && x.owner_id === q.ownerId) || (!q.ownerId && q.guestId && x.guest_id === q.guestId)),
      ).length;
    },
    async claimGuestDesigns(guestId, ownerId) {
      let n = 0;
      for (const x of d().designs) if (x.guest_id === guestId && !x.owner_id) { x.owner_id = ownerId; n++; }
      for (const o of d().orders) if (o.guest_id === guestId && !o.user_id) o.user_id = ownerId;
      save();
      return n;
    },
    async addVersion(v) {
      const row: VersionRow = { ...clone(v), id: randomUUID(), created_at: now() };
      d().versions.push(row);
      save();
      return clone(row);
    },
    async getVersion(designId, version) {
      const r = d().versions.find((x) => x.design_id === designId && x.version === version);
      return r ? clone(r) : null;
    },
    async listVersions(designId) {
      return d()
        .versions.filter((x) => x.design_id === designId)
        .sort((a, b) => a.version - b.version)
        .map(({ model: _m, blueprint: _b, ...rest }) => (void _m, void _b, clone(rest)));
    },
    async createJob(j) {
      const row: JobRow = { ...j, id: randomUUID(), status: "queued", attempts: 0, error: null, created_at: now(), started_at: null, finished_at: null };
      d().jobs.push(row);
      save();
      return clone(row);
    },
    async getJob(id) {
      const r = d().jobs.find((x) => x.id === id);
      return r ? clone(r) : null;
    },
    async claimJob(id) {
      const r = d().jobs.find((x) => x.id === id);
      if (!r || r.status !== "queued") return null;
      r.status = "running";
      r.started_at = now();
      r.attempts += 1;
      save();
      return clone(r);
    },
    async updateJob(id, patch) {
      const r = d().jobs.find((x) => x.id === id);
      if (r) Object.assign(r, patch);
      save();
    },
    async listQueuedJobs(olderThan, limit) {
      return d().jobs.filter((x) => x.status === "queued" && x.created_at <= olderThan).slice(0, limit).map(clone);
    },
    async latestJob(designId) {
      const r = d().jobs.filter((x) => x.design_id === designId).sort(byNewest)[0];
      return r ? clone(r) : null;
    },
    async createOrder(o) {
      const row: OrderRow = { ...o, id: randomUUID(), created_at: now(), updated_at: now() };
      d().orders.push(row);
      save();
      return clone(row);
    },
    async getOrder(id) {
      const r = d().orders.find((x) => x.id === id);
      return r ? clone(r) : null;
    },
    async getOrderByNumber(number) {
      const r = d().orders.find((x) => x.number === number);
      return r ? clone(r) : null;
    },
    async getOrderByStripeSession(sid) {
      const r = d().orders.find((x) => x.stripe_session_id === sid);
      return r ? clone(r) : null;
    },
    async updateOrder(id, patch) {
      const r = d().orders.find((x) => x.id === id);
      if (!r) return null;
      Object.assign(r, patch, { updated_at: now() });
      save();
      return clone(r);
    },
    async listOrders(q) {
      const st = q.status ? (Array.isArray(q.status) ? q.status : [q.status]) : null;
      return d()
        .orders.filter(
          (x) => (!q.userId || x.user_id === q.userId) && (!q.guestId || x.guest_id === q.guestId) && (!st || st.includes(x.status)),
        )
        .sort(byNewest)
        .slice(0, q.limit ?? 100)
        .map(clone);
    },
    async addOrderEvent(e) {
      d().events.push({ ...e, id: randomUUID(), created_at: now() });
      save();
    },
    async listOrderEvents(orderId) {
      return d().events.filter((x) => x.order_id === orderId).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(clone);
    },
    async createApiKey(k) {
      const row: ApiKeyRow = { ...k, id: randomUUID(), created_at: now(), last_used_at: null, revoked_at: null };
      d().keys.push(row);
      save();
      return clone(row);
    },
    async findApiKey(hash) {
      const r = d().keys.find((x) => x.key_hash === hash && !x.revoked_at);
      return r ? clone(r) : null;
    },
    async listApiKeys(userId) {
      return d().keys.filter((x) => x.user_id === userId).sort(byNewest).map(clone);
    },
    async revokeApiKey(id, userId) {
      const r = d().keys.find((x) => x.id === id && x.user_id === userId);
      if (r) r.revoked_at = now();
      save();
    },
    async touchApiKey(id) {
      const r = d().keys.find((x) => x.id === id);
      if (r) r.last_used_at = now();
      save();
    },
    async logModeration(m) {
      d().moderation.push({ ...m, id: randomUUID(), created_at: now() });
      save();
    },
    async listModeration(limit) {
      return d().moderation.slice().sort(byNewest).slice(0, limit).map(clone);
    },
    async audit(actor, action, target, data) {
      d().audit.push({ actor, action, target, data, at: now() });
      save();
    },
    async isAdminProfile() {
      return false;
    },
  };
}
