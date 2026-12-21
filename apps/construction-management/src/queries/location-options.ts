import { queryOptions } from "@tanstack/react-query";

import type { ConstructionProjectsLocationOptionsResponseModel } from "@/app/api/construction/projects/projects/[id]/location-options/location-options-models";
import type {
  LocationNames,
  LocationRef,
} from "@/src/shared-kernel/location-ref";

import { apiJson } from "./http";
import { PROJECTS_API, PROJECTS_KEY } from "./projects";

/** What the location picker offers on a Project (CM-403). */
export type LocationOptions = ConstructionProjectsLocationOptionsResponseModel;

export function locationOptionsKey(projectId: string) {
  return [...PROJECTS_KEY, "location-options", projectId] as const;
}

/**
 * The picker's Locations. Always stale, so a form opened after someone
 * added a Location refetches in the background.
 */
export function locationOptionsQuery(projectId: string) {
  return queryOptions({
    queryKey: locationOptionsKey(projectId),
    queryFn: () =>
      apiJson<LocationOptions>(
        `${PROJECTS_API}/${encodeURIComponent(projectId)}/location-options`,
      ),
    staleTime: 0,
  });
}

/**
 * The name a LocationRef points at, from the picker's options; null when
 * its Location is not offered (any more).
 */
export function locationNames(
  options: LocationOptions,
  ref: LocationRef,
): LocationNames | null {
  const name = options.locations.find((row) => row.id === ref.locationId)?.name;
  return name == null ? null : { type: ref.type, name };
}
