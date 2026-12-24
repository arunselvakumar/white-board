import posthog, {
  type PostHogConfig,
} from "posthog-js/dist/module.slim.no-external";

import { cleanPageView } from "./clean-page-view";
import type { PageViewSettings } from "./page-view-settings";
import {
  forgetPageViews,
  onForgetPageViews,
  PAGE_VIEW_STORAGE_NAME,
  remembersAnotherUser,
} from "./page-view-storage";

/** The project stays on PostHog's US cloud (ADR CM-0081 §9). */
const POSTHOG_ORIGIN = "https://us.i.posthog.com";

/**
 * Everything PostHog's script can collect by itself is off, and it asks
 * PostHog for no settings that could turn it on (ADR CM-0081 §1). Each option
 * is set here because the defaults change between versions.
 */
const COLLECT_NOTHING: Partial<PostHogConfig> = {
  advanced_disable_flags: true,
  autocapture: false,
  capture_dead_clicks: false,
  capture_exceptions: false,
  capture_heatmaps: false,
  capture_pageleave: false,
  capture_pageview: false,
  capture_performance: false,
  disable_conversations: true,
  disable_external_dependency_loading: true,
  disable_product_tours: true,
  disable_session_recording: true,
  disable_surveys: true,
  disable_web_experiments: true,
  opt_in_site_apps: false,
  rageclick: false,
  save_campaign_params: false,
  save_referrer: false,
};

let current: PageViewSettings | null = null;
let lastPath: string | null = null;

function start(settings: PageViewSettings): void {
  if (remembersAnotherUser(settings.userId)) forgetPageViews();
  onForgetPageViews(() => {
    current = null;
    lastPath = null;
    // Stops the script writing its storage again after it is cleared.
    posthog.set_config({ disable_persistence: true });
  });
  // The same person as the server's events.
  const bootstrap = { distinctID: settings.userId, isIdentifiedID: true };
  if (posthog.__loaded) {
    posthog.set_config({ disable_persistence: false });
    posthog.reset({ resetDeviceID: true, bootstrap });
    return;
  }
  posthog.init(settings.token, {
    ...COLLECT_NOTHING,
    api_host: POSTHOG_ORIGIN,
    debug: false,
    persistence: "localStorage",
    persistence_name: PAGE_VIEW_STORAGE_NAME,
    bootstrap,
    person_profiles: "identified_only",
    before_send: (event) =>
      current == null
        ? null
        : cleanPageView(event, current, window.location.origin),
  });
}

/** One page view. The same path again, such as a new search, is not one. */
export function sendPageView(settings: PageViewSettings, path: string): void {
  if (current == null) start(settings);
  current = settings;
  if (path === lastPath) return;
  lastPath = path;
  posthog.capture("$pageview", { $pathname: path });
}
