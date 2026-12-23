import type { Prisma } from "@repo/construction-db";

import type { LocationPlace } from "../domain/location";

type PlaceColumns = Pick<
  Prisma.ConstructionProjectsLocationGetPayload<object>,
  "address" | "city" | "stateCode" | "pincode" | "latitude" | "longitude"
>;

/** The place columns as one value; the database keeps them all set or all null. */
export function placeOf(row: PlaceColumns): LocationPlace | null {
  const { address, city, stateCode, pincode, latitude, longitude } = row;
  if (
    address == null ||
    city == null ||
    stateCode == null ||
    pincode == null ||
    latitude == null ||
    longitude == null
  )
    return null;
  return {
    address,
    city,
    stateCode,
    pincode,
    latitude: latitude.toNumber(),
    longitude: longitude.toNumber(),
  };
}

export function placeColumns(place: LocationPlace | null) {
  return {
    address: place?.address ?? null,
    city: place?.city ?? null,
    stateCode: place?.stateCode ?? null,
    pincode: place?.pincode ?? null,
    latitude: place?.latitude.toFixed(6) ?? null,
    longitude: place?.longitude.toFixed(6) ?? null,
  };
}
