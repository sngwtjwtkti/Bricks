import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/public-keys";

/**
 * Runs before pages and API routes:
 * 1. gives every visitor a guest id cookie (so guest designs can be found again),
 * 2. refreshes the Supabase sign-in session when Supabase is configured.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  // sessions only matter once Supabase sign-in is on (the server has the secret key)
  if (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    await supabase.auth.getUser();
  }
  if (!request.cookies.get("wb_guest")) {
    const id = crypto.randomUUID();
    request.cookies.set("wb_guest", id);
    const next = NextResponse.next({ request });
    for (const c of response.cookies.getAll()) next.cookies.set(c);
    next.cookies.set("wb_guest", id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
    response = next;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|mediapipe/|api/v1|api/mcp|api/stripe|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
