"use client";

import { reportClientError } from "@repo/logging/browser";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";

import { NoAccess } from "@/components/no-access";
import { isPermissionDenied } from "@/src/queries/http";

/**
 * The nearest boundary to every page. A read the Role refused says so (ADR
 * CM-0059); it keeps its type only when it failed in the browser, so a page
 * that prefetches checks access itself.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, { kind: "render", source: "page" });
  }, [error]);
  return isPermissionDenied(error) ? (
    <NoAccess />
  ) : (
    <LoadFailed reset={reset} />
  );
}

/**
 * A page that failed to load, on the server (its prefetch) or in the browser
 * (a later refetch). Try again clears TanStack's errored queries, asks the
 * server for the page again, and resets this boundary (ADR-0052).
 */
function LoadFailed({ reset }: { reset: () => void }) {
  const router = useRouter();
  const { reset: resetQueries } = useQueryErrorResetBoundary();
  const [pending, startTransition] = useTransition();

  return (
    <div className="w-full p-6">
      <EmptyState
        icon={WarningCircleIcon}
        tone="danger"
        orbit={false}
        title="Couldn't load this page"
        description="Please try again."
        className="bg-card border"
        actions={
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              startTransition(() => {
                resetQueries();
                router.refresh();
                reset();
              });
            }}
          >
            Try again
          </Button>
        }
      />
    </div>
  );
}
