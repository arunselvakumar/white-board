import { useSyncExternalStore } from "react";

const noSubscription = () => () => undefined;

/** False on the server and during hydration, true after. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
