"use client";

import { SkeletonGroup, SkeletonText } from "@repo/ui/components/skeleton-kit";

import { SectionHeader } from "./structure-parts";

/*
 * Locations while they load (ADR-0047): the real section header; bars
 * where the data goes.
 */

const WIDTHS = ["58%", "44%", "66%", "50%"];

/** Locations: the real header, then the locations. */
export function LocationsSkeleton() {
  return (
    <div className="w-full max-w-5xl space-y-5 p-6">
      <SectionHeader title="Locations" meta={<SkeletonText width="10rem" />} />
      <SkeletonGroup label="Loading Locations">
        <ul className="bg-card divide-y rounded-xl border">
          {WIDTHS.map((width, row) => (
            <li key={row} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <SkeletonText size="base" width={width} />
                <SkeletonText width="35%" />
              </div>
            </li>
          ))}
        </ul>
      </SkeletonGroup>
    </div>
  );
}
