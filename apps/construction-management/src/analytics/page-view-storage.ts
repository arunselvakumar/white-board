/** Where PostHog's script remembers the visit: local storage, no cookie. */
export const PAGE_VIEW_STORAGE_NAME = "page_views";

const KEY_PREFIXES = ["ph_", "__ph"];

let running: (() => void) | null = null;

/** Registers how to stop the script, once it runs. */
export function onForgetPageViews(stop: () => void): void {
  running = stop;
}

function clear(storage: Storage): void {
  for (const key of Object.keys(storage))
    if (KEY_PREFIXES.some((prefix) => key.startsWith(prefix)))
      storage.removeItem(key);
}

/**
 * Stops page views and clears what was remembered (ADR CM-0081 §4): on sign
 * out, when a User turns Share usage data off, and before another User's.
 */
export function forgetPageViews(): void {
  running?.();
  try {
    clear(window.localStorage);
    clear(window.sessionStorage);
  } catch {
    // The browser keeps no storage for this site, so nothing is there.
  }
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
