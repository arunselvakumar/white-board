import { z } from "zod";

import type { LocationOptions } from "@/src/composition/location-resolver";

const named = z.object({ id: z.uuid(), name: z.string() });

/** What the location picker offers on a Project: its Locations. */
export const ConstructionProjectsLocationOptionsResponseModel = z.object({
  locations: z
    .array(named)
    .describe(
      "The Project's Locations in the Team Member's order. Empty for a Project with nothing to locate an entry at.",
    ),
});

export type ConstructionProjectsLocationOptionsResponseModel = z.infer<
  typeof ConstructionProjectsLocationOptionsResponseModel
>;

export function toLocationOptionsResponse(
  options: LocationOptions,
): ConstructionProjectsLocationOptionsResponseModel {
  return { locations: options.locations };
}
