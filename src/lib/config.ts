/**
 * Which services are switched on. Everything has a free fallback so the app runs with no keys at all
 * ("demo mode"): templates instead of Claude, an in-memory store instead of Supabase, a fake checkout
 * instead of Stripe, console logs instead of email, and the sandbox supplier.
 */
export const config = {
  supabase: !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  supabaseAdmin: !!(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)),
  stripe: !!process.env.STRIPE_SECRET_KEY,
  resend: !!process.env.RESEND_API_KEY,
  ai: !!process.env.ANTHROPIC_API_KEY,
  posthog: !!process.env.NEXT_PUBLIC_POSTHOG_KEY,
};

/** Demo mode: no database. Data lives in memory (and a local file in development). */
export const demoMode = () => !config.supabaseAdmin;

export const adminEmails = () =>
  (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export const limits = {
  guestPerDay: Number(process.env.GUEST_DESIGNS_PER_DAY || 3),
  userPerDay: Number(process.env.USER_DESIGNS_PER_DAY || 10),
  editsPerDesign: Number(process.env.EDITS_PER_DESIGN || 15),
};
