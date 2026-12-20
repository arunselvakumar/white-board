import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LockSimpleIcon } from "@phosphor-icons/react/ssr";
import { buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";

import { NO_ACCESS_PATH } from "@/app/app/_components/app-shell/home-path";

import { viewerHomePath } from "../_lib/viewer-home";

export const metadata: Metadata = { title: "No access yet" };

/**
 * Where a Team Member lands when their Role opens nothing (ADR CM-0059).
 * Once it does, this page goes to their home instead.
 */
export default async function NoAccessPage() {
  const home = await viewerHomePath();
  if (home !== NO_ACCESS_PATH) redirect(home);
  return (
    <div className="w-full max-w-4xl p-6">
      <EmptyState
        icon={LockSimpleIcon}
        tone="neutral"
        orbit={false}
        title="Your Role doesn't open anything yet"
        description="Ask the Owner of your Company to give your Role access, then open this page again."
        className="bg-card border"
        actions={
          <Link
            href="/app/profile"
            className={buttonVariants({ variant: "outline" })}
          >
            My Profile
          </Link>
        }
      />
    </div>
  );
}
