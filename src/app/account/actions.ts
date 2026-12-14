"use server";
import { revalidatePath } from "next/cache";
import { createApiKey } from "@/lib/apikeys";
import { getViewer } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function newKey(_prev: { secret?: string; error?: string } | null, form: FormData) {
  const v = await getViewer();
  if (!v.userId) return { error: "Sign in first." };
  const existing = (await getStore().listApiKeys(v.userId)).filter((k) => !k.revoked_at);
  if (existing.length >= 5) return { error: "You can have up to 5 keys. Revoke one first." };
  const { secret } = await createApiKey(v.userId, String(form.get("name") ?? ""));
  revalidatePath("/account");
  return { secret };
}

export async function revokeKey(form: FormData) {
  const v = await getViewer();
  if (!v.userId) return;
  await getStore().revokeApiKey(String(form.get("id")), v.userId);
  revalidatePath("/account");
}
