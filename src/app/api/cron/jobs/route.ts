import { sweepJobs } from "@/lib/designs";
import { json } from "@/lib/http";
import { syncSupplierStatus } from "@/lib/orders";

export const maxDuration = 300;

/** Picks up design jobs that weren't run straight away and asks suppliers for shipping news. Vercel Cron calls this with CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "unauthorized" }, 401);
  if (!secret && process.env.VERCEL) return json({ error: "set CRON_SECRET" }, 401);
  const ran = await sweepJobs();
  const shipped = await syncSupplierStatus();
  return json({ ran, shipped });
}
