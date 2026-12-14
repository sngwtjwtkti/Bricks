"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-renders the server page every few seconds while `active` (for example, waiting for a payment webhook). */
export default function AutoRefresh({ active, everyMs = 3000, maxTries = 20 }: { active: boolean; everyMs?: number; maxTries?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let n = 0;
    const t = setInterval(() => {
      if (++n > maxTries) return clearInterval(t);
      router.refresh();
    }, everyMs);
    return () => clearInterval(t);
  }, [active, everyMs, maxTries, router]);
  return null;
}
