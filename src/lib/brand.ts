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

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, "");
