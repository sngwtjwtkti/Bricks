"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

export default function LoginForm({ mode, next, error }: { mode: "supabase" | "demo"; next: string; error: string | null }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(error ? "That sign-in link didn't work. Try again." : null);
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  if (mode === "demo")
    return (
      <form action="/auth/demo" method="post" className="space-y-3">
        <p className="rounded-xl bg-sun-50 px-4 py-3 text-sm text-ink-900">Demo mode: sign-in isn't connected yet, so any email works and no email is sent.</p>
        <input type="hidden" name="next" value={next} />
        <input name="email" type="email" required placeholder="you@example.com" className="field px-4 py-3" />
        <button className="btn-brick btn-blue w-full px-4 py-3">Continue</button>
      </form>
    );

  const magic = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    if (error) setErr(error.message);
    else setSent(true);
  };
  const google = async () => {
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) setErr(error.message);
  };

  if (sent) return <p className="rounded-xl bg-mint-50 px-4 py-3 text-mint-700">Check your inbox: we sent a sign-in link to {email}.</p>;
  return (
    <div className="space-y-4">
      <button onClick={google} className="btn-ghost w-full justify-center px-4 py-3">Continue with Google</button>
      <div className="text-center text-sm text-ink-400">or</div>
      <form onSubmit={magic} className="space-y-3">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field px-4 py-3" />
        <button className="btn-brick btn-blue w-full px-4 py-3">Email me a sign-in link</button>
      </form>
      {err && <p className="text-sm text-coral-700">{err}</p>}
    </div>
  );
}
