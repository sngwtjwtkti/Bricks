/** API keys: shown once on creation, stored only as a SHA-256 hash. */
import { createHash, randomBytes } from "node:crypto";
import { getStore } from "./store";

const hash = (k: string) => createHash("sha256").update(k).digest("hex");

export async function createApiKey(userId: string, name: string) {
  const secret = `wb_${randomBytes(24).toString("base64url")}`;
  const row = await getStore().createApiKey({ user_id: userId, name: name.slice(0, 60) || "API key", prefix: secret.slice(0, 10), key_hash: hash(secret) });
  return { row, secret };
}

export async function apiKeyFrom(req: Request, endpoint: string) {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(wb_[A-Za-z0-9_-]+)$/.exec(h.trim());
  const key = m?.[1] ?? req.headers.get("x-api-key");
  if (!key) return null;
  const row = await getStore().findApiKey(hash(key));
  if (row) await getStore().touchApiKey(row.id, endpoint).catch(() => {});
  return row;
}
