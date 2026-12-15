/**
 * Public (browser-safe) keys, with the project's own values as defaults so a fresh deploy is wired
 * to the right Supabase project and analytics without setting anything. Environment variables win.
 * These keys are meant to be public: the Supabase publishable key only allows what the database's
 * row-level security allows, and the PostHog key can only send events. Secret keys never go here.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://xmfzzmmmgyoingzhohdz.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_DeX7WkFtOhczGjpw7RvVig_dXjZQcVH";
/**
 * PostHog project key ("Default project", US cloud), used by production builds only so local
 * development sends nothing. Set NEXT_PUBLIC_POSTHOG_KEY=off to switch analytics off.
 */
const ph = process.env.NEXT_PUBLIC_POSTHOG_KEY || (process.env.NODE_ENV === "production" ? "phc_wCNyKmynZvbHEGmUot5RbKttimWkr9w7J8ssQwWvk47f" : "");
export const POSTHOG_KEY = ph === "off" ? "" : ph;
export const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
