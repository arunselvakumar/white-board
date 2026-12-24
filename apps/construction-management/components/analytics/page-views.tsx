"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import type { PageViewSettings } from "@/src/analytics/page-view-settings";
import { forgetPageViews } from "@/src/analytics/page-view-storage";

/**
 * Sends a page view for each page opened under `/app` (ADR CM-0081 §4).
 * Without settings PostHog's script is not even loaded: analytics is off, the
 * User turned it off, or White Board staff are signed in as them.
 */
export function PageViews({ settings }: { settings: PageViewSettings | null }) {
  const pathname = usePathname();
  useEffect(() => {
    if (settings == null) {
      forgetPageViews();
      return;
    }
    let left = false;
    import("@/src/analytics/send-page-view")
      .then(({ sendPageView }) => {
        if (!left) sendPageView(settings, pathname);
      })
      // Offline, or blocked in this browser. The page works without it.
      .catch(() => undefined);
    return () => {
      left = true;
    };
  }, [settings, pathname]);
  return null;
}
