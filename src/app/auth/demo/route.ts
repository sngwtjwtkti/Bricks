import { NextResponse } from "next/server";
import { authMode, DEMO_COOKIE, demoUserId } from "@/lib/auth";
import { claimGuestWork } from "@/lib/claim";

/** Demo sign-in (only when Supabase Auth isn't configured). */
export async function POST(req: Request) {
  const url = new URL(req.url);
  if (authMode() !== "demo") return NextResponse.redirect(new URL("/login", url.origin), 303);
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const nextParam = String(form.get("next") ?? "/account");
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/account";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.redirect(new URL("/login?error=email", url.origin), 303);
  await claimGuestWork(demoUserId(email));
  const res = NextResponse.redirect(new URL(next, url.origin), 303);
  res.cookies.set(DEMO_COOKIE, email, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
