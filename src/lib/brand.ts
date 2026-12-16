/**
 * Brand settings in one place, so the working name is easy to change.
 * Working name: Wishbrick (assumption: picked from Wishbrick / Kitsmith / Snapdream; not trademark-checked yet).
 */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "Wishbrick",
  tagline: "Describe it. We design it. We ship the bricks.",
  supportEmail: process.env.SUPPORT_EMAIL || "hello@example.com",
  // Required wording: never use the LEGO name for our product; we only say we're compatible and not affiliated.
  disclaimer: "Bricks compatible with major brick brands. Not made, sponsored or endorsed by the LEGO Group.",
};

/**
 * The site's own address, used in Stripe return links, emails and API answers.
 * On Vercel production it falls back to the project's production domain, never to the one-off
 * deployment address (VERCEL_URL), which keeps serving that old build after the next deploy.
 */
const vercelHost =
  process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_URL;

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000")).replace(/\/$/, "");
