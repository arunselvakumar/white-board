import type { PageViewSettings } from "./page-view-settings";
import { forgetPageViews, watchForStop } from "./page-view-storage";

/**
 * Sends a page view, once the server says it still may (ADR CM-0081 §4).
 * `settings` are as old as the app's layout, and the User may since have turned
 * Share usage data off on another device. No answer means no page view.
 * `mayStillSend` asks the server.
 */
export async function pageOpened(
  settings: PageViewSettings,
  path: string,
  mayStillSend: () => Promise<boolean>,
): Promise<void> {
  const stopped = watchForStop();
  try {
    const allowed = await mayStillSend();
    if (stopped()) return;
    if (!allowed) {
      forgetPageViews();
      return;
    }
    const { sendPageView } = await import("./send-page-view");
    if (!stopped()) sendPageView(settings, path);
  } catch {
    // Offline, signed out, or blocked in this browser. The page works without
    // it.
  }
}
