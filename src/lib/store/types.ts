import type { Blueprint, Tier } from "../engine/blueprint";
import type { Model } from "../engine/build";

export type DesignStatus = "queued" | "running" | "ready" | "failed" | "blocked";
export type Visibility = "private" | "unlisted" | "public";
export type Quality = "standard" | "premium";

export interface DesignRow {
  id: string;
  owner_id: string | null;
  guest_id: string | null;
  prompt: string;
  title: string;
  tier: Tier;
  quality: Quality;
  status: DesignStatus;
  current_version: number;
  visibility: Visibility;
  cost_usd: number;
  error: string | null;
  source: "web" | "api" | "mcp";
  created_at: string;
  updated_at: string;
}

export interface VersionRow {
  id: string;
  design_id: string;
  version: number;
  instruction: string | null;
  blueprint: Blueprint;
  model: Model;
  piece_count: number;
  engine: string;
  notes: string[];
  cost_usd: number;
  created_at: string;
}

export interface JobRow {
  id: string;
  kind: "design" | "edit";
  design_id: string;
  payload: { instruction?: string; version?: number };
  status: "queued" | "running" | "done" | "failed";
  attempts: number;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export type OrderStatus =
  | "pending_payment"
  | "in_review"
  | "approved"
  | "placed"
  | "shipped"
  | "delivered"
  | "on_hold"
  | "cancelled"
  | "refunded";

export interface Address {
  name?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
}

export interface OrderRow {
  id: string;
  number: string;
  user_id: string | null;
  guest_id: string | null;
  email: string | null;
  design_id: string;
  version: number;
  title: string;
  tier: Tier;
  piece_count: number;
  kit_cents: number;
  /** "Make it alive" electronics add-on (0 when the kit is ordered without it). */
  life_cents: number;
  /** The Bring to life plan frozen at checkout: nodes, ports, electronics to pack. */
  life_plan: unknown | null;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  currency: string;
  country: string;
  shipping_address: Address | null;
  stripe_session_id: string | null;
  stripe_payment_intent: string | null;
  supplier: string | null;
  supplier_order_id: string | null;
  supplier_status: string | null;
  tracking_url: string | null;
  staff_notes: string | null;
  status: OrderStatus;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderEventRow {
  id: string;
  order_id: string;
  kind: string;
  message: string;
  actor: string;
  created_at: string;
}

export interface ApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  prefix: string;
  key_hash: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface ModerationRow {
  id: string;
  user_id: string | null;
  guest_id: string | null;
  prompt: string;
  category: string;
  reason: string;
  created_at: string;
}

export interface Owner {
  ownerId?: string | null;
  guestId?: string | null;
}

type New<T, K extends keyof T = never> = Omit<T, "id" | "created_at" | "updated_at" | K> & Partial<Pick<T, K>>;

export interface Store {
  kind: "memory" | "supabase";
  createDesign(d: New<DesignRow>): Promise<DesignRow>;
  getDesign(id: string): Promise<DesignRow | null>;
  updateDesign(id: string, patch: Partial<DesignRow>): Promise<DesignRow | null>;
  listDesigns(q: Owner & { status?: string; visibility?: Visibility; limit?: number }): Promise<DesignRow[]>;
  countDesignsSince(q: Owner, sinceIso: string): Promise<number>;
  claimGuestDesigns(guestId: string, ownerId: string): Promise<number>;

  addVersion(v: Omit<VersionRow, "id" | "created_at">): Promise<VersionRow>;
  getVersion(designId: string, version: number): Promise<VersionRow | null>;
  listVersions(designId: string): Promise<Omit<VersionRow, "model" | "blueprint">[]>;

  createJob(j: Omit<JobRow, "id" | "created_at" | "started_at" | "finished_at" | "attempts" | "error" | "status">): Promise<JobRow>;
  getJob(id: string): Promise<JobRow | null>;
  /** Atomically move a job from queued to running. Returns null if someone else took it. */
  claimJob(id: string): Promise<JobRow | null>;
  updateJob(id: string, patch: Partial<JobRow>): Promise<void>;
  listQueuedJobs(olderThanIso: string, limit: number): Promise<JobRow[]>;
  latestJob(designId: string): Promise<JobRow | null>;

  createOrder(o: New<OrderRow>): Promise<OrderRow>;
  getOrder(id: string): Promise<OrderRow | null>;
  getOrderByNumber(number: string): Promise<OrderRow | null>;
  getOrderByStripeSession(sessionId: string): Promise<OrderRow | null>;
  updateOrder(id: string, patch: Partial<OrderRow>): Promise<OrderRow | null>;
  listOrders(q: { userId?: string; guestId?: string; status?: OrderStatus | OrderStatus[]; limit?: number }): Promise<OrderRow[]>;
  addOrderEvent(e: Omit<OrderEventRow, "id" | "created_at">): Promise<void>;
  listOrderEvents(orderId: string): Promise<OrderEventRow[]>;

  createApiKey(k: Omit<ApiKeyRow, "id" | "created_at" | "last_used_at" | "revoked_at">): Promise<ApiKeyRow>;
  findApiKey(hash: string): Promise<ApiKeyRow | null>;
  listApiKeys(userId: string): Promise<ApiKeyRow[]>;
  revokeApiKey(id: string, userId: string): Promise<void>;
  touchApiKey(id: string, endpoint: string): Promise<void>;

  logModeration(m: Omit<ModerationRow, "id" | "created_at">): Promise<void>;
  listModeration(limit: number): Promise<ModerationRow[]>;
  audit(actor: string, action: string, target: string, data?: unknown): Promise<void>;
  isAdminProfile(userId: string): Promise<boolean>;
}
