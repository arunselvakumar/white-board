import { LockSimpleIcon } from "@phosphor-icons/react/ssr";
import { EmptyState } from "@repo/ui/components/empty-state";

import { ForgetDeniedReads } from "@/components/forget-denied-reads";

/** A page the viewer's Role does not open, said plainly (ADR CM-0059). */
export function NoAccess({ what = "this page" }: { what?: string }) {
  return (
    <div className="w-full max-w-4xl p-6">
      <ForgetDeniedReads />
      <EmptyState
        icon={LockSimpleIcon}
        tone="neutral"
        orbit={false}
        title={`You don't have access to ${what}`}
        description="Your Role does not include it. Ask the Owner if you need it."
        className="bg-card border"
      />
    </div>
  );
}
