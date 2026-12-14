"use server";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth";
import { DesignError } from "@/lib/designs";
import { staffAction } from "@/lib/orders";

export async function orderAction(_prev: { error?: string; ok?: string } | null, form: FormData) {
  const v = await getViewer();
  if (!v.isAdmin) return { error: "Staff only." };
  const id = String(form.get("id"));
  const action = String(form.get("action"));
  try {
    await staffAction(id, action, v.email ?? v.userId ?? "staff", {
      note: String(form.get("note") ?? "") || undefined,
      tracking: String(form.get("tracking") ?? "") || undefined,
      supplier: String(form.get("supplier") ?? "") || undefined,
    });
    revalidatePath(`/admin/orders/${id}`);
    return { ok: "Done." };
  } catch (err) {
    return { error: err instanceof DesignError ? err.message : "Something went wrong." };
  }
}
