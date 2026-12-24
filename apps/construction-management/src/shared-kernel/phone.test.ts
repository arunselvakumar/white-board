import { describe, expect, it } from "vitest";

import { isIndianPhone } from "./phone";

describe("Indian phone numbers (ADR CM-0079)", () => {
  it.each([
    "0422 2345678",
    "(044) 2345-6789",
    "98400 12345",
    "+91 98400 12345",
    "+91-422-2345678",
    "+  91 98400 12345",
  ])("takes %s", (typed) => {
    expect(isIndianPhone(typed)).toBe(true);
  });

  it.each([
    "",
    "call me",
    "12345",
    "+91 98",
    "+1 415 555 0100",
    "+971501234567",
  ])("refuses “%s”", (typed) => {
    expect(isIndianPhone(typed)).toBe(false);
  });
});
