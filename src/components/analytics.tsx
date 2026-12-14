"use client";
/** Product analytics (PostHog). Does nothing unless NEXT_PUBLIC_POSTHOG_KEY is set. */
import posthog from "posthog-js";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
let started = false;

export function track(event: string, props: Record<string, unknown> = {}) {
  if (KEY && started) posthog.capture(event, props);
}

export default function Analytics({ userId }: { userId: string | null }) {
  const path = usePathname();
  useEffect(() => {
    if (!KEY || started) return;
    posthog.init(KEY, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      capture_pageview: false,
      person_profiles: "identified_only",
    });
    started = true;
  }, []);
  useEffect(() => {
    if (KEY && started && userId) posthog.identify(userId);
  }, [userId]);
  useEffect(() => {
    if (KEY && started) posthog.capture("$pageview");
  }, [path]);
  return null;
}
