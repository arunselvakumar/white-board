import type { CaptureResult } from "posthog-js/dist/module.slim.no-external";

import { pageOf } from "./app-pages";
import type { PageViewSettings } from "./page-view-settings";

/**
 * What PostHog's script may add to a page view (ADR CM-0081 §4). It collects
 * more, such as the page's title, the referrer and the first address of the
 * visit, and a new version may collect more still.
 */
const KEPT_PROPERTIES = [
  // PostHog takes no event without these.
  "token",
  "$insert_id",
  "$time",
  "$process_person_profile",
  "$is_identified",
  // One visit, and one tab of it. Random ids.
  "$session_id",
  "$window_id",
  "$browser",
  "$browser_version",
  "$os",
  "$os_version",
  "$device_type",
  "$lib",
  "$lib_version",
] as const;

/**
 * The page view as sent: rebuilt, so that whatever is not named here is left
 * out. Null for any other event.
 */
export function cleanPageView(
  event: CaptureResult,
  settings: PageViewSettings,
  origin: string,
): CaptureResult | null {
  if (event.event !== "$pageview") return null;
  const page = pageOf(String(event.properties["$pathname"]));
  const properties: CaptureResult["properties"] = {};
  for (const name of KEPT_PROPERTIES) {
    const value: unknown = event.properties[name];
    if (value !== undefined) properties[name] = value;
  }
  return {
    uuid: event.uuid,
    event: event.event,
    ...(event.timestamp === undefined ? {} : { timestamp: event.timestamp }),
    properties: {
      ...properties,
      distinct_id: settings.userId,
      ...settings.facts,
      $pathname: page,
      $current_url: `${origin}/${page.replace(/^\//, "")}`,
      // The project discards the address as well; neither is enough alone.
      $geoip_disable: true,
    },
  };
}
