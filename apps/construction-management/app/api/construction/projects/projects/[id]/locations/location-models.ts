import { z } from "zod";

import type { LocationView } from "@/src/projects/application/structure-read-model";
import {
  LOCATION_ADDRESS_MAX,
  LOCATION_CITY_MAX,
  LOCATION_DESCRIPTION_MAX,
  LOCATION_NAME_MAX,
} from "@/src/projects/domain/location";

export const ConstructionProjectsLocationParamsModel = z.object({
  id: z.uuid(),
  locationId: z.uuid(),
});

/** Where a Location is: its address and its pin on the map. */
export const ConstructionProjectsLocationPlaceModel = z.object({
  address: z
    .string()
    .describe(
      `Plot or survey number, street and area; at most ${String(LOCATION_ADDRESS_MAX)} characters. 400 LOCATION_ADDRESS_REQUIRED, LOCATION_ADDRESS_TOO_LONG.`,
    ),
  city: z
    .string()
    .describe(
      `City or town; at most ${String(LOCATION_CITY_MAX)} characters. 400 LOCATION_CITY_REQUIRED, LOCATION_CITY_TOO_LONG.`,
    ),
  stateCode: z
    .string()
    .describe("GST state code, such as 33. 400 LOCATION_STATE_INVALID."),
  pincode: z.string().describe("Six digits. 400 LOCATION_PINCODE_INVALID."),
  latitude: z
    .number()
    .describe(
      "Degrees from -90 to 90, kept to six decimals. 400 LOCATION_LATITUDE_INVALID.",
    ),
  longitude: z
    .number()
    .describe(
      "Degrees from -180 to 180, kept to six decimals. 400 LOCATION_LONGITUDE_INVALID.",
    ),
});

export const ConstructionProjectsLocationResponseModel = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  place: ConstructionProjectsLocationPlaceModel.nullable().describe(
    "Address and GPS; null on a Location nobody has tagged yet.",
  ),
  position: z.int().describe("Order on the Locations screen and in pickers."),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso
    .datetime()
    .describe("Send it back as `expectedUpdatedAt` when you edit."),
});

export type ConstructionProjectsLocationResponseModel = z.infer<
  typeof ConstructionProjectsLocationResponseModel
>;

/**
 * A Project's Locations in order. A Project names a handful, so the list
 * is not paged.
 */
export const ListConstructionProjectsLocationsResponseModel = z.object({
  items: z.array(ConstructionProjectsLocationResponseModel),
});

export type ListConstructionProjectsLocationsResponseModel = z.infer<
  typeof ListConstructionProjectsLocationsResponseModel
>;

const locationFields = {
  name: z
    .string()
    .describe(
      `Required; at most ${String(LOCATION_NAME_MAX)} characters, unique on the Project ignoring case. 400 LOCATION_NAME_REQUIRED, LOCATION_NAME_TOO_LONG; 409 LOCATION_NAME_IN_USE.`,
    ),
  description: z
    .string()
    .nullable()
    .optional()
    .describe(
      `At most ${String(LOCATION_DESCRIPTION_MAX)} characters; blank or null for none. 400 LOCATION_DESCRIPTION_TOO_LONG.`,
    ),
  place: ConstructionProjectsLocationPlaceModel,
};

export const CreateConstructionProjectsLocationRequestModel =
  z.object(locationFields);

export type CreateConstructionProjectsLocationRequestModel = z.infer<
  typeof CreateConstructionProjectsLocationRequestModel
>;

export const UpdateConstructionProjectsLocationRequestModel = z.object({
  ...locationFields,
  expectedUpdatedAt: z.iso
    .datetime()
    .describe(
      "The `updatedAt` you loaded. A mismatch is 409 LOCATION_CHANGED.",
    ),
});

export type UpdateConstructionProjectsLocationRequestModel = z.infer<
  typeof UpdateConstructionProjectsLocationRequestModel
>;

export const MoveConstructionProjectsLocationRequestModel = z.object({
  direction: z
    .enum(["up", "down"])
    .describe(
      "Swap places with the Location above or below; at the top or bottom nothing changes.",
    ),
});

export type MoveConstructionProjectsLocationRequestModel = z.infer<
  typeof MoveConstructionProjectsLocationRequestModel
>;

export function toLocationResponse(
  location: LocationView,
): ConstructionProjectsLocationResponseModel {
  return {
    id: location.id,
    name: location.name,
    description: location.description,
    place: location.place,
    position: location.position,
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
  };
}
