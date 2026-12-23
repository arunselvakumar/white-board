"use client";

import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonGroup, SkeletonText } from "@repo/ui/components/skeleton-kit";

import { SectionHeader } from "./structure-parts";

/*
 * Locations while they load (ADR-0047): the real section header; bars
 * where the data goes.
 */

const WIDTHS = ["58%", "44%", "66%", "50%"];

/** The box a Locations map fills once Leaflet has loaded. */
export function LocationMapSkeleton({ className }: { className: string }) {
  return (
    <SkeletonGroup label="Loading the map">
      <Skeleton className={className} />
    </SkeletonGroup>
  );
}

/** Locations: the real header, the map, then the addresses. */
export function LocationsSkeleton() {
  return (
    <div className="w-full max-w-5xl space-y-5 p-6">
      <SectionHeader title="Locations" meta={<SkeletonText width="10rem" />} />
      <SkeletonGroup label="Loading Locations">
        <div className="bg-card overflow-hidden rounded-xl border">
          <Skeleton className="h-72 w-full rounded-none sm:h-96" />
          <ul className="divide-y border-t">
            {WIDTHS.map((width, row) => (
              <li key={row} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <SkeletonText size="base" width={width} />
                  <SkeletonText width="35%" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </SkeletonGroup>
    </div>
  );
}
