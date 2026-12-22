import type { ReactNode } from "react";
import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonGroup, SkeletonText } from "@repo/ui/components/skeleton-kit";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";

const NAME_WIDTHS = ["9rem", "7rem", "6rem", "11rem", "8rem"];

/** Role Management while it loads: its header, search, then closed Departments. */
export function RolesListSkeleton({
  meta,
  actions,
}: {
  meta: string;
  actions?: ReactNode;
}) {
  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader title="Role Management" meta={meta} actions={actions} />
        <SkeletonGroup label="Loading Role Management" className="space-y-3">
          <Skeleton className="h-10 w-full rounded-lg sm:max-w-xs" />
          {NAME_WIDTHS.map((width) => (
            <div
              key={width}
              className="bg-card flex items-center gap-3 rounded-xl border px-4 py-3"
            >
              <Skeleton className="size-5 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <SkeletonText size="base" width={width} />
                <SkeletonText width="40%" />
              </div>
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg sm:w-28" />
            </div>
          ))}
        </SkeletonGroup>
      </div>
    </div>
  );
}
