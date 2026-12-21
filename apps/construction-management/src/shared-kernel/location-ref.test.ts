import { describe, expect, it } from "vitest";

import { DomainError } from "./domain-error";
import { newId } from "./ids";
import {
  locationLabel,
  locationRef,
  storedLocationRef,
  type LocationRefInput,
} from "./location-ref";

function failure(input: LocationRefInput): DomainError {
  try {
    locationRef(input);
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError");
}

describe("locationRef", () => {
  it("cleans a Location ref: the id trimmed and lower-cased", () => {
    const id = newId();
    expect(
      locationRef({ type: " location ", locationId: ` ${id.toUpperCase()} ` }),
    ).toEqual({ type: "location", locationId: id });
  });

  it("needs a known Location Type", () => {
    for (const type of [undefined, null, "", "  "])
      expect(failure({ type })).toMatchObject({
        code: "LOCATION_TYPE_REQUIRED",
        kind: "invalid",
        details: { field: "type" },
      });
  });

  it("refuses the types ADR CM-0061 removed like any unknown type", () => {
    for (const type of ["unit", "wing", "amenity", "common_development"])
      expect(failure({ type, locationId: newId() })).toMatchObject({
        code: "LOCATION_TYPE_INVALID",
        kind: "invalid",
        details: { field: "type" },
      });
  });

  it("needs the Location id", () => {
    expect(failure({ type: "location", locationId: " " })).toMatchObject({
      code: "LOCATION_ID_REQUIRED",
      message: "Choose a Location.",
      details: { field: "locationId" },
    });
  });

  it("refuses an id that is not a uuid, naming it", () => {
    expect(failure({ type: "location", locationId: "culvert" })).toMatchObject({
      code: "LOCATION_ID_INVALID",
      details: { field: "locationId", ids: ["culvert"] },
    });
  });
});

describe("locationLabel", () => {
  it("names the Location after its type", () => {
    expect(locationLabel({ type: "location", name: "Culvert C3" })).toBe(
      "Location · Culvert C3",
    );
  });
});

describe("storedLocationRef", () => {
  it("reads no location from NULL, JSON null and the {} next dev writes", () => {
    for (const value of [null, undefined, {}, [], "location", 3])
      expect(storedLocationRef(value)).toBeNull();
  });

  it("reads a ref of a removed type as no location", () => {
    expect(
      storedLocationRef({ type: "wing", wingId: "w1", floorIds: ["f1"] }),
    ).toBeNull();
    expect(
      storedLocationRef({ type: "amenity", developmentId: "d1" }),
    ).toBeNull();
  });

  it("needs the Location id", () => {
    expect(storedLocationRef({ type: "location" })).toBeNull();
    expect(storedLocationRef({ type: "location", locationId: "" })).toBeNull();
  });

  it("reads a Location back, dropping stray fields", () => {
    expect(
      storedLocationRef({ type: "location", locationId: "l1", unitIds: ["u"] }),
    ).toEqual({ type: "location", locationId: "l1" });
  });
});
