"use client";
import { useActionState } from "react";
import { newKey } from "@/app/account/actions";

export default function NewKeyForm() {
  const [state, action, pending] = useActionState(newKey, null);
  return (
    <div className="space-y-3">
      <form action={action} className="flex gap-2">
        <input name="name" placeholder="Key name, e.g. my app" className="field flex-1 text-sm" />
        <button disabled={pending} className="btn-brick btn-blue px-4 py-2 text-sm">Create key</button>
      </form>
      {state?.error && <p className="text-sm text-coral-700">{state.error}</p>}
      {state?.secret && (
        <div className="rounded-xl bg-mint-50 p-3 text-sm">
          <p className="font-medium text-mint-700">Copy this key now. You won't see it again.</p>
          <code className="mt-1 block break-all rounded bg-white px-2 py-1">{state.secret}</code>
        </div>
      )}
    </div>
  );
}
