import { describe, expect, it } from "vitest";

import { DomainError } from "@/src/shared-kernel/domain-error";
import { LOCATION_PLACE } from "@/test/location-place";

import { locationDetails, locationPlace } from "./location";

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
  throw new Error("Expected a DomainError");
}

describe("locationDetails", () => {
  it("tidies the name, address, city and PIN code", () => {
    expect(
      locationDetails({
        name: "  Culvert   C3 ",
        description: " ",
        place: {
          ...LOCATION_PLACE,
          address: `  ${LOCATION_PLACE.address} `,
          city: " Coimbatore  North ",
          pincode: " 641 005 ",
          longitude: 77.02136749,
        },
      }),
    ).toEqual({
      name: "Culvert C3",
      description: null,
      place: { ...LOCATION_PLACE, city: "Coimbatore North" },
    });
  });

  it("refuses coordinates off the globe and numbers that are not numbers", () => {
    for (const [wrong, code] of [
      [{ latitude: Number.NaN }, "LOCATION_LATITUDE_INVALID"],
      [{ latitude: -90.000001 }, "LOCATION_LATITUDE_INVALID"],
      [{ longitude: 180.000001 }, "LOCATION_LONGITUDE_INVALID"],
      [{ pincode: "041005" }, "LOCATION_PINCODE_INVALID"],
    ] as const)
      expect(codeOf(() => locationPlace({ ...LOCATION_PLACE, ...wrong }))).toBe(
        code,
      );
  });
});
