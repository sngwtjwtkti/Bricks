"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DemoPayForm({ orderId, email }: { orderId: string; email: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/checkout/demo/${orderId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(data?.error?.message ?? "Something went wrong.");
    }
    router.push(`/orders/${orderId}`);
  }
  const field = "w-full rounded-xl border border-stone-300 px-3 py-2";
  return (
    <form action={submit} className="space-y-3">
      <input name="email" type="email" required defaultValue={email ?? ""} placeholder="Email for order updates" className={field} />
      <input name="name" required placeholder="Full name" className={field} />
      <input name="line1" required placeholder="Street address" className={field} />
      <div className="flex gap-2">
        <input name="city" required placeholder="City" className={field} />
        <input name="postal_code" required placeholder="Postcode" className={field} />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className="w-full rounded-full bg-orange-500 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Placing…" : "Place test order (no charge)"}</button>
    </form>
  );
}
