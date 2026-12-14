import { NextResponse } from "next/server";
import { authMode, DEMO_COOKIE } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const url = new URL(req.url);
  const res = NextResponse.redirect(new URL("/", url.origin), 303);
  if (authMode() === "supabase") await (await supabaseServer()).auth.signOut();
  res.cookies.delete(DEMO_COOKIE);
  return res;
}
