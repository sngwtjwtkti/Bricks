"use client";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import Studio, { type DesignData } from "./studio";

/** Shows a design the browser kept from its own request (demo mode with no database). */
export default function LocalDesign({ id, signedIn, email }: { id: string; signedIn: boolean; email: string | null }) {
  // null on the server (not read yet), the stored text or "" in the browser
  const raw = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return sessionStorage.getItem(`wb:design:${id}`) ?? "";
      } catch {
        return "";
      }
    },
    () => null,
  );
  const d = useMemo<DesignData | null | undefined>(() => {
    if (raw === null) return undefined;
    try {
      return raw ? { ...(JSON.parse(raw) as DesignData), local: true } : null;
    } catch {
      return null;
    }
  }, [raw]);
  if (d === undefined) return <div className="grid min-h-[50vh] place-items-center text-ink-400">Loading…</div>;
  if (d === null)
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-3xl font-semibold">We couldn't find that</h1>
        <p className="mt-2 text-ink-600">This preview site keeps designs only in the tab that made them.</p>
        <Link href="/" className="btn-brick btn-blue mt-6 px-5 py-2">Design something new</Link>
      </div>
    );
  return <Studio initial={d} signedIn={signedIn} email={email} />;
}
