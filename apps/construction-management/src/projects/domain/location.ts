import { DomainError, notFound } from "@/src/shared-kernel/domain-error";
import { isLatitude, isLongitude } from "@/src/shared-kernel/geo";
import { isGstStateCode } from "@/src/shared-kernel/gst-states";

/** Spaces tidied. */
function tidyName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export const LOCATION_NAME_MAX = 80;
export const LOCATION_DESCRIPTION_MAX = 300;
export const LOCATION_ADDRESS_MAX = 300;
export const LOCATION_CITY_MAX = 80;
/** An Indian PIN code: six digits, the first not 0. */
export const PINCODE = /^[1-9]\d{5}$/;

export const locationNotFound = () =>
  notFound("LOCATION_NOT_FOUND", "This Location was not found.");

/** Where a Location is: its address and its pin on the map. */
export type LocationPlace = {
  /** Plot or survey number, street and area; line breaks kept. */
  address: string;
  city: string;
  /** A GST state code of `GST_STATES`. */
  stateCode: string;
  pincode: string;
  /** Degrees, six decimals (about 10 cm). */
  latitude: number;
  longitude: number;
};

export type LocationDetailsInput = {
  name: string;
  description?: string | null;
  place: LocationPlace;
};

export type LocationDetails = {
  name: string;
  description: string | null;
  /** Null only on a Location nobody has tagged yet (ADR CM-0074). */
  place: LocationPlace | null;
};

function sixDecimals(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** Address, city, state, PIN code and GPS: every one required. */
export function locationPlace(input: LocationPlace): LocationPlace {
  const address = input.address.trim();
  if (address === "")
    throw new DomainError("LOCATION_ADDRESS_REQUIRED", "Enter the address.");
  if (address.length > LOCATION_ADDRESS_MAX)
    throw new DomainError(
      "LOCATION_ADDRESS_TOO_LONG",
      `Address must be at most ${String(LOCATION_ADDRESS_MAX)} characters.`,
    );
  const city = tidyName(input.city);
  if (city === "")
    throw new DomainError("LOCATION_CITY_REQUIRED", "Enter the city or town.");
  if (city.length > LOCATION_CITY_MAX)
    throw new DomainError(
      "LOCATION_CITY_TOO_LONG",
      `City or town must be at most ${String(LOCATION_CITY_MAX)} characters.`,
    );
  if (!isGstStateCode(input.stateCode))
    throw new DomainError("LOCATION_STATE_INVALID", "Choose the state.");
  const pincode = input.pincode.replace(/\s+/g, "");
  if (!PINCODE.test(pincode))
    throw new DomainError(
      "LOCATION_PINCODE_INVALID",
      "Enter a 6-digit PIN code.",
    );
  if (!isLatitude(input.latitude))
    throw new DomainError(
      "LOCATION_LATITUDE_INVALID",
      "Latitude is a number from -90 to 90.",
    );
  if (!isLongitude(input.longitude))
    throw new DomainError(
      "LOCATION_LONGITUDE_INVALID",
      "Longitude is a number from -180 to 180.",
    );
  return {
    address,
    city,
    stateCode: input.stateCode,
    pincode,
    latitude: sixDecimals(input.latitude),
    longitude: sixDecimals(input.longitude),
  };
}

/**
 * A Location's form: name required (≤ 80, spaces tidied), description
 * optional (≤ 300; blank is none), and where it is.
 */
export function locationDetails(input: LocationDetailsInput): LocationDetails {
  const name = tidyName(input.name);
  if (name.length === 0)
    throw new DomainError("LOCATION_NAME_REQUIRED", "Enter the Location name.");
  if (name.length > LOCATION_NAME_MAX)
    throw new DomainError(
      "LOCATION_NAME_TOO_LONG",
      `Location name must be at most ${String(LOCATION_NAME_MAX)} characters.`,
    );
  const description = input.description?.trim() ?? "";
  if (description.length > LOCATION_DESCRIPTION_MAX)
    throw new DomainError(
      "LOCATION_DESCRIPTION_TOO_LONG",
      `Description must be at most ${String(LOCATION_DESCRIPTION_MAX)} characters.`,
    );
  return {
    name,
    description: description === "" ? null : description,
    place: locationPlace(input.place),
  };
}

export type LocationProps = LocationDetails & {
  id: string;
  workspaceId: string;
  projectId: string;
  /** Order on the Locations screen and in pickers. */
  position: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  deletedAt: Date | null;
};

/**
 * A named place on a non-building Project (ADR CM-0013 §4): "Chainage
 * 0+000 – 2+500", "Culvert C3". The name is unique in the Project ignoring
 * case (the store enforces it); the Team Member orders the list.
 */
export class Location {
  private constructor(private props: LocationProps) {}

  static create(input: {
    id: string;
    workspaceId: string;
    projectId: string;
    details: LocationDetailsInput;
    position: number;
    by: string;
    now: Date;
  }): Location {
    return new Location({
      ...locationDetails(input.details),
      id: input.id,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      position: input.position,
      createdAt: input.now,
      updatedAt: input.now,
      createdBy: input.by,
      updatedBy: input.by,
      deletedAt: null,
    });
  }

  static reconstitute(props: LocationProps): Location {
    return new Location(props);
  }

  get id(): string {
    return this.props.id;
  }
  get workspaceId(): string {
    return this.props.workspaceId;
  }
  get projectId(): string {
    return this.props.projectId;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string | null {
    return this.props.description;
  }
  get place(): LocationPlace | null {
    return this.props.place;
  }
  get position(): number {
    return this.props.position;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }

  get details(): LocationDetails {
    return {
      name: this.props.name,
      description: this.props.description,
      place: this.props.place,
    };
  }

  update(details: LocationDetailsInput, by: string, now: Date): void {
    this.props = {
      ...this.props,
      ...locationDetails(details),
      updatedAt: now,
      updatedBy: by,
    };
  }

  /** A new place in the order (up / down swaps with the neighbour). */
  moveTo(position: number, by: string, now: Date): void {
    this.props = { ...this.props, position, updatedAt: now, updatedBy: by };
  }

  delete(by: string, now: Date): void {
    if (this.props.deletedAt != null) throw locationNotFound();
    this.props = {
      ...this.props,
      deletedAt: now,
      updatedAt: now,
      updatedBy: by,
    };
  }
}
