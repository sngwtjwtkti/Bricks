"use client";
/** Product analytics (PostHog), on the project's key unless NEXT_PUBLIC_POSTHOG_KEY says otherwise ("off" switches it off). */
import posthog from "posthog-js";
import { POSTHOG_HOST, POSTHOG_KEY } from "@/lib/public-keys";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const KEY = POSTHOG_KEY;
let started = false;

export function track(event: string, props: Record<string, unknown> = {}) {
  if (KEY && started) posthog.capture(event, props);
}

export default function Analytics({ userId }: { userId: string | null }) {
  const path = usePathname();
  useEffect(() => {
    if (!KEY || started) return;
    posthog.init(KEY, {
      api_host: POSTHOG_HOST,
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
