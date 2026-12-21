import { DomainError } from "./domain-error";
import { isUuid } from "./ids";

/**
 * Where on a Project a site entry happened: one of the Project's
 * Locations (ADR CM-0013 §7; Wings and Amenities were removed by ADR
 * CM-0061 §4). The id is opaque: the `LocationResolver` the composition
 * root builds from the projects context checks it belongs to the entry's
 * Project.
 */
export type LocationRef = { type: "location"; locationId: string };

export type LocationType = LocationRef["type"];

export const LOCATION_TYPES = [
  { key: "location", label: "Location" },
] as const satisfies readonly { key: LocationType; label: string }[];

/** A LocationRef as it arrives from a request, before `locationRef` checks it. */
export type LocationRefInput = {
  type?: string | null;
  locationId?: string | null;
};

function invalid(
  code: string,
  message: string,
  details: { field: string; ids?: string[] },
): DomainError {
  return new DomainError(code, message, { details });
}

export function isLocationType(value: string): value is LocationType {
  return LOCATION_TYPES.some((item) => item.key === value);
}

/**
 * Cleans and checks the shape of a LocationRef: a known type and a uuid
 * Location id, trimmed and lower-cased. Throws 400 DomainErrors with
 * `details.field`; a type other than `location` (the removed `wing`,
 * `amenity` and `common_development` included) is `LOCATION_TYPE_INVALID`.
 * Whether the id is the Project's is the `LocationResolver`'s check.
 */
export function locationRef(input: LocationRefInput): LocationRef {
  const type = input.type?.trim() ?? "";
  if (type === "")
    throw invalid("LOCATION_TYPE_REQUIRED", "Choose a Location Type.", {
      field: "type",
    });
  if (!isLocationType(type))
    throw invalid("LOCATION_TYPE_INVALID", "This Location Type is not known.", {
      field: "type",
    });
  const id = input.locationId?.trim().toLowerCase() ?? "";
  if (id === "")
    throw invalid("LOCATION_ID_REQUIRED", "Choose a Location.", {
      field: "locationId",
    });
  if (!isUuid(id))
    throw invalid("LOCATION_ID_INVALID", "This location is not valid.", {
      field: "locationId",
      ids: [id],
    });
  return { type, locationId: id };
}

/**
 * A LocationRef read back from a JSON column, or null. Anything that is
 * not a `location` with its id reads as no location: SQL NULL, JSON
 * `null`, the `{}` that `next dev` writes for `Prisma.DbNull`, and a
 * Wing or Amenity ref stored before ADR CM-0061.
 */
export function storedLocationRef(json: unknown): LocationRef | null {
  if (typeof json !== "object" || json == null || Array.isArray(json))
    return null;
  const value = json as Record<string, unknown>;
  const locationId = value["locationId"];
  return value["type"] === "location" &&
    typeof locationId === "string" &&
    locationId !== ""
    ? { type: "location", locationId }
    : null;
}

/** The name a LocationRef points at, for its one-line label. */
export type LocationNames = { type: LocationType; name: string };

/** One line for a LocationRef: "Location · Culvert C3". */
export function locationLabel(names: LocationNames): string {
  return `Location · ${names.name}`;
}

/**
 * Checks a LocationRef against a Project: the Location exists, is live
 * and is the Project's. Throws a 400 DomainError naming the problem — 400
 * like every unknown-id check in the app, not 422.
 */
export type LocationResolver = {
  assertOnProject(
    workspaceId: string,
    projectId: string,
    ref: LocationRef,
  ): Promise<void>;
};
