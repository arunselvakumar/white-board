import { useCompanySignOut } from "@repo/auth/construction/react";
import { useCallback } from "react";

import { forgetPageViews } from "@/src/analytics/page-view-storage";

/** Signs out, and clears what page views remembered (ADR CM-0081 §4). */
export function useSignOut() {
  const { signOut: endSession, fetchStatus } = useCompanySignOut();
  const signOut = useCallback(
    (redirectTo?: string) => {
      forgetPageViews();
      return endSession(redirectTo);
    },
    [endSession],
  );
  return { signOut, fetchStatus };
}
