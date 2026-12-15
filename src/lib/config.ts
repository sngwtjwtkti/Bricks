/**
 * Which services are switched on. Everything has a free fallback so the app runs with no keys at all
 * ("demo mode"): templates instead of Claude, an in-memory store instead of Supabase, a fake checkout
 * instead of Stripe, console logs instead of email, and the sandbox supplier.
 */
import { POSTHOG_KEY } from "./public-keys";

const supabaseSecret = !!(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);

export const config = {
  /**
   * Supabase sign-in and data switch on together, once the server has the secret key. The URL and
   * publishable key have built-in defaults (public-keys.ts), so the secret key is the only switch.
   */
  supabase: supabaseSecret,
  supabaseAdmin: supabaseSecret,
  stripe: !!process.env.STRIPE_SECRET_KEY,
  resend: !!process.env.RESEND_API_KEY,
  ai: !!process.env.ANTHROPIC_API_KEY,
  posthog: !!POSTHOG_KEY,
};

/** Demo mode: no database. Data lives in memory (and a local file in development). */
export const demoMode = () => !config.supabaseAdmin;

/**
 * Demo mode on a serverless host (Vercel): each server instance has its own memory, so a design made
 * by one request is invisible to the next. Designs then run inside the request that starts them, and
 * the browser keeps the finished design to show it.
 */
export const ephemeralStore = () => demoMode() && !!process.env.VERCEL;

export const adminEmails = () =>
  (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export const limits = {
  guestPerDay: Number(process.env.GUEST_DESIGNS_PER_DAY || 3),
  userPerDay: Number(process.env.USER_DESIGNS_PER_DAY || 10),
  editsPerDesign: Number(process.env.EDITS_PER_DESIGN || 15),
};
