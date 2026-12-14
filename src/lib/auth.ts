/**
 * Who is asking. Signed-in users come from Supabase Auth; in demo mode (no Supabase keys) a
 * "demo sign-in" cookie stands in. Guests get a random id cookie (set by the proxy) so their
 * designs can be found again and claimed when they sign in.
 */
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { adminEmails, config } from "./config";
import { getStore } from "./store";
import { supabaseServer } from "./supabase/server";

export const GUEST_COOKIE = "wb_guest";
export const DEMO_COOKIE = "wb_demo_user";

export interface Viewer {
  userId: string | null;
  email: string | null;
  isAdmin: boolean;
  guestId: string | null;
}

export const authMode = (): "supabase" | "demo" => (config.supabase ? "supabase" : "demo");

/** Demo users get a stable uuid-shaped id derived from their email. */
export function demoUserId(email: string) {
  const h = createHash("sha256").update(email.toLowerCase()).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function isAdmin(userId: string | null, email: string | null) {
  if (!userId) return false;
  const list = adminEmails();
  if (authMode() === "demo") {
    // Demo sign-in has no password, so it never grants staff access on a live production deployment.
    if (process.env.VERCEL_ENV === "production" && process.env.ALLOW_DEMO_ADMIN !== "1") return false;
    return list.length === 0 || (!!email && list.includes(email.toLowerCase()));
  }
  if (email && list.includes(email.toLowerCase())) return true;
  try {
    return await getStore().isAdminProfile(userId);
  } catch {
    return false;
  }
}

export async function getViewer(): Promise<Viewer> {
  const jar = await cookies();
  const guestId = jar.get(GUEST_COOKIE)?.value ?? null;
  let userId: string | null = null;
  let email: string | null = null;
  if (authMode() === "supabase") {
    try {
      const sb = await supabaseServer();
      const { data } = await sb.auth.getUser();
      if (data.user) {
        userId = data.user.id;
        email = data.user.email ?? null;
      }
    } catch {
      /* not signed in */
    }
  } else {
    const demo = jar.get(DEMO_COOKIE)?.value;
    if (demo && /^[^@\s]+@[^@\s]+$/.test(demo)) {
      email = demo;
      userId = demoUserId(demo);
    }
  }
  return { userId, email, guestId, isAdmin: await isAdmin(userId, email) };
}

export function ownsDesign(v: Viewer, d: { owner_id: string | null; guest_id: string | null }) {
  if (v.userId && d.owner_id === v.userId) return true;
  return !d.owner_id && !!v.guestId && d.guest_id === v.guestId;
}
