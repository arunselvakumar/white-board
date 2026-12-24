/** Where PostHog's script remembers the visit: local storage, no cookie. */
export const PAGE_VIEW_STORAGE_NAME = "page_views";

const KEY_PREFIXES = ["ph_", "__ph"];

let running: (() => void) | null = null;
/** How often page views were stopped, and whether for good. */
let stops = 0;
let ended = false;

/** Registers how to stop the script, once it runs. */
export function onForgetPageViews(stop: () => void): void {
  running = stop;
}

function clear(storage: Storage): void {
  for (const key of Object.keys(storage))
    if (KEY_PREFIXES.some((prefix) => key.startsWith(prefix)))
      storage.removeItem(key);
}

/** For a page view that has to wait: tells whether they were stopped since. */
export function watchForStop(): () => boolean {
  const before = stops;
  return () => ended || stops !== before;
}

/**
 * Stops page views and clears what was remembered (ADR CM-0081 §4): when a
 * User turns Share usage data off, and before another User's.
 */
export function forgetPageViews(): void {
  stops += 1;
  running?.();
  try {
    clear(window.localStorage);
    clear(window.sessionStorage);
  } catch {
    // The browser keeps no storage for this site, so nothing is there.
  }
}

/**
 * As `forgetPageViews`, until the page is loaded again, as it is after signing
 * out: a page opened or still waiting meanwhile must not start them again.
 */
export function endPageViews(): void {
  ended = true;
  forgetPageViews();
}

/** Whether what is remembered is another User's. */
export function remembersAnotherUser(userId: string): boolean {
  try {
    const stored = window.localStorage.getItem(`ph_${PAGE_VIEW_STORAGE_NAME}`);
    return stored != null && !stored.includes(JSON.stringify(userId));
  } catch {
    return false;
  }
}
