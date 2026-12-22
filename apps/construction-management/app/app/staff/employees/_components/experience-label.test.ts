import { expect, it } from "vitest";

import { experienceLabel } from "./experience-label";

it("says years and months, leaving out a zero", () => {
  expect(experienceLabel(0)).toBe("Less than a month");
  expect(experienceLabel(1)).toBe("1 month");
  expect(experienceLabel(12)).toBe("1 year");
  expect(experienceLabel(50)).toBe("4 years 2 months");
});
