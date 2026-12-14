import { cookies } from "next/headers";
import { GUEST_COOKIE } from "./auth";
import { getStore } from "./store";

/** After sign-in, move the guest's designs and orders to the account. */
export async function claimGuestWork(userId: string) {
  const guest = (await cookies()).get(GUEST_COOKIE)?.value;
  if (guest) await getStore().claimGuestDesigns(guest, userId);
}
