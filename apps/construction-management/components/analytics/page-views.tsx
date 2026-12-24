"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { pageOpened } from "@/src/analytics/page-opened";
import type { PageViewSettings } from "@/src/analytics/page-view-settings";
import { forgetPageViews } from "@/src/analytics/page-view-storage";
import { mayPageViewsBeSent } from "@/src/queries/account";

/**
 * Sends a page view for each page opened under `/app` (ADR CM-0081 §4).
 * Without settings PostHog's script is not even loaded: analytics is off, the
 * User turned it off, or White Board staff are signed in as them.
 */
export function PageViews({ settings }: { settings: PageViewSettings | null }) {
  const pathname = usePathname();
  useEffect(() => {
    if (settings == null) forgetPageViews();
    else void pageOpened(settings, pathname, mayPageViewsBeSent);
  }, [settings, pathname]);
  return null;
}
