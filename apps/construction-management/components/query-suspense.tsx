"use client";

import { QueryErrorResetBoundary, useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import {
  Component,
  type ReactNode,
  Suspense,
  useEffect,
  useSyncExternalStore,
} from "react";
import { WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import {
  SkeletonGroup,
  SkeletonText,
  TableSkeleton,
} from "@repo/ui/components/skeleton-kit";

import { NoAccess } from "@/components/no-access";
import { isServerRendered } from "@/lib/server-rendered-routes";
import { QueryHttpError } from "@/src/queries/http";
import { menuAccessQuery } from "@/src/queries/menu-access";

/**
 * The root fallback for a page that suspends before its own skeleton: the
 * `p-6` frame, a page header and a table, the shape most pages have
 * (ADR-0047). Pages that look different render their own skeleton.
 */
export function PageFallback() {
  return (
    <div className="w-full p-6">
      <SkeletonGroup className="w-full max-w-4xl space-y-6">
        <div className="space-y-1">
          <SkeletonText size="3xl" width="min(16rem, 70vw)" />
          <SkeletonText width="min(22rem, 80vw)" />
        </div>
        <TableSkeleton
          bordered
          columns={[
            { header: <SkeletonText width="4rem" /> },
            { header: <SkeletonText width="5rem" />, kind: "muted" },
            { header: <SkeletonText width="4rem" />, kind: "muted" },
            { header: null, kind: "badge", className: "w-24" },
          ]}
        />
      </SkeletonGroup>
    </div>
  );
}

const noSubscription = () => () => undefined;

/** False on the server and during hydration, true after. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/**
 * Page reads run in the browser only (ADR-0026): query functions fetch
 * relative `/api/...` URLs with the browser's Session cookie, which the
 * server render has neither of. The shell around this renders on the server.
 *
 * The boundary is not remounted on navigation: a link click is a transition,
 * so the current page stays until the next one can show its own skeleton,
 * instead of flashing this fallback first. An error is cleared when the
 * path changes.
 */
export function QuerySuspense({
  children,
  fallback = <PageFallback />,
  serverFallback = fallback,
}: {
  children: ReactNode;
  /** What shows while loading; `null` for a section that may stay empty. */
  fallback?: ReactNode;
  /**
   * What the server sends in its place (the page has not run yet). The
   * root layout sends nothing, so a page's first skeleton is its own.
   */
  serverFallback?: ReactNode;
}) {
  const pathname = usePathname();
  const isClient = useIsClient();

  // A path that prefetches on the server renders here too, and its route's
  // `loading.tsx` is its only Suspense boundary: a second one above it
  // would reveal the page in two throttled steps (ADR-0052).
  const serverRendered = isServerRendered(pathname);
  if (!isClient && !serverRendered) return serverFallback;

  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <QueryErrorBoundary onReset={reset} resetKey={pathname}>
          {serverRendered ? (
            children
          ) : (
            <Suspense fallback={fallback}>{children}</Suspense>
          )}
        </QueryErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}

/**
 * A page whose read the Role refuses. The menu offered it, so the Role may
 * have changed since: the menus read it again (ADR CM-0059).
 */
function PageNoAccess() {
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: menuAccessQuery.queryKey });
  }, [queryClient]);
  return <NoAccess />;
}

type QueryErrorBoundaryProps = {
  children: ReactNode;
  onReset: () => void;
  /** The page's path: when it changes, a shown error is cleared. */
  resetKey: string;
};

type QueryErrorBoundaryState = {
  error: Error | null;
};

class QueryErrorBoundary extends Component<
  QueryErrorBoundaryProps,
  QueryErrorBoundaryState
> {
  override state: QueryErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): QueryErrorBoundaryState {
    return { error };
  }

  override componentDidUpdate(previous: QueryErrorBoundaryProps) {
    if (this.state.error != null && previous.resetKey !== this.props.resetKey) {
      this.props.onReset();
      this.setState({ error: null });
    }
  }

  override render() {
    const { error } = this.state;
    if (error instanceof QueryHttpError && error.code === "PERMISSION_DENIED")
      return <PageNoAccess />;
    if (error != null) {
      return (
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
              onClick={() => {
                this.props.onReset();
                this.setState({ error: null });
              }}
            >
              Try again
            </Button>
          }
        />
      );
    }

    return this.props.children;
  }
}
