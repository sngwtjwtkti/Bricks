"use client";
import { useActionState } from "react";
import { newKey } from "@/app/account/actions";

export default function NewKeyForm() {
  const [state, action, pending] = useActionState(newKey, null);
  return (
    <div className="space-y-3">
      <form action={action} className="flex gap-2">
        <input name="name" placeholder="Key name, e.g. my app" className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm" />
        <button disabled={pending} className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white">Create key</button>
      </form>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.secret && (
        <div className="rounded-xl bg-green-50 p-3 text-sm">
          <p className="font-medium text-green-900">Copy this key now. You won't see it again.</p>
          <code className="mt-1 block break-all rounded bg-white px-2 py-1">{state.secret}</code>
        </div>
      )}
    </div>
  );
}
