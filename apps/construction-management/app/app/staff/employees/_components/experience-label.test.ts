import { expect, it } from "vitest";

import { addExperience } from "@/src/labour/domain/experience";

import { experienceLabel, totalExperienceLabel } from "./experience-label";

it("says years and months, leaving out a zero", () => {
  expect(experienceLabel(0)).toBe("Less than a month");
  expect(experienceLabel(1)).toBe("1 month");
  expect(experienceLabel(12)).toBe("1 year");
  expect(experienceLabel(50)).toBe("4 years 2 months");
});

it("says what the total is made of", () => {
  const label = (before: number | null, here: number | null) =>
    totalExperienceLabel(addExperience(before, here));
  expect(label(72, 36)).toBe("9 years (6 years before joining, 3 years here)");
  expect(label(72, 0)).toBe("6 years before joining");
  expect(label(72, null)).toBe("6 years before joining");
  expect(label(0, null)).toBe("Less than a month before joining");
  expect(label(null, 36)).toBe("3 years here");
  expect(label(0, 0)).toBe("Less than a month here");
  expect(label(null, null)).toBeNull();
});
