import { describe, expect, it } from "vitest";

import { coordinate, coordinatePair, coordinatesText } from "./coordinates";

describe("coordinates", () => {
  it("reads a typed number and nothing else", () => {
    expect(coordinate(" 10.994666 ")).toBe(10.994666);
    expect(coordinate("-0.5")).toBe(-0.5);
    for (const text of ["", "10.", "10,99", "north", "1e3"])
      expect(coordinate(text), text).toBeNull();
  });

  it("reads back the pair it writes", () => {
    const text = coordinatesText({ latitude: 10.994666, longitude: 77.02 });
    expect(text).toBe("10.994666, 77.020000");
    expect(coordinatePair(text)).toEqual({
      latitude: "10.994666",
      longitude: "77.020000",
    });
    for (const other of ["10.994666", "10, 77, 5", "Plot 14, Lakeview Road"])
      expect(coordinatePair(other), other).toBeNull();
  });
});
