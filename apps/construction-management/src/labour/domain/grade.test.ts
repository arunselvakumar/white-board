import { describe, expect, it } from "vitest";

import { DomainError } from "@/src/shared-kernel/domain-error";

import { Grade, gradeLabel, sortByName, type GradeLevelInput } from "./grade";
import { STANDARD_GRADES } from "./standard-grades";

const NOW = new Date("2026-12-19T06:00:00Z");
const LATER = new Date("2026-12-20T06:00:00Z");

function grade(levels: GradeLevelInput[] = [{ name: "L1" }]) {
  return Grade.create({
    id: "g1",
    workspaceId: "w1",
    name: "  G7 ",
    description: " Skilled   worker ",
    levels,
    by: "u1",
    now: NOW,
  });
}

function errorOf(run: () => unknown): DomainError {
  try {
    run();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("expected a DomainError");
}

describe("Grade (ADR CM-0056)", () => {
  it("tidies names and keeps a blank experience as none", () => {
    const made = grade([
      { name: " L1 ", experience: "  " },
      { name: "L2", experience: " 1 to  2 years " },
    ]);
    expect(made.name).toBe("G7");
    expect(made.description).toBe("Skilled worker");
    expect(
      made.levels.map(({ name, experience }) => [name, experience]),
    ).toEqual([
      ["L1", null],
      ["L2", "1 to 2 years"],
    ]);
  });

  it("sorts names with numbers in order", () => {
    expect(
      sortByName([{ name: "G10" }, { name: "G2" }, { name: "g1" }]).map(
        (item) => item.name,
      ),
    ).toEqual(["g1", "G2", "G10"]);
  });

  it.each([
    ["GRADE_NAME_REQUIRED", { name: " ", levels: [] }],
    ["GRADE_NAME_TOO_LONG", { name: "G".repeat(21), levels: [] }],
    [
      "GRADE_DESCRIPTION_TOO_LONG",
      { name: "G7", description: "x".repeat(101), levels: [] },
    ],
    [
      "GRADE_TOO_MANY_LEVELS",
      {
        name: "G7",
        levels: Array.from({ length: 21 }, (_, n) => ({
          name: `L${String(n)}`,
        })),
      },
    ],
  ])("refuses with %s", (code, input) => {
    expect(
      errorOf(() => {
        grade().update({ ...input, by: "u1", now: LATER });
      }).code,
    ).toBe(code);
  });

  it.each([
    ["GRADE_LEVEL_NAME_REQUIRED", { name: "" }],
    ["GRADE_LEVEL_NAME_TOO_LONG", { name: "L".repeat(21) }],
    ["GRADE_LEVEL_DUPLICATE", { name: "l1" }],
    [
      "GRADE_LEVEL_EXPERIENCE_TOO_LONG",
      { name: "L2", experience: "x".repeat(61) },
    ],
    ["GRADE_LEVEL_NOT_FOUND", { id: "other", name: "L2" }],
  ])("says which Level has %s", (code, second) => {
    const error = errorOf(() => grade([{ name: "L1" }, second]));
    expect(error.code).toBe(code);
    expect(error.details).toEqual({ level: 1 });
  });

  it("keeps a Level's id through a rename, and drops one left out", () => {
    const made = grade([{ name: "L1" }, { name: "L2" }]);
    const [first] = made.levels;
    made.update({
      name: "G7",
      levels: [{ id: first?.id, name: "Junior" }, { name: "Senior" }],
      by: "u2",
      now: LATER,
    });
    expect(made.levels.map((level) => level.name)).toEqual([
      "Junior",
      "Senior",
    ]);
    expect(made.levels[0]?.id).toBe(first?.id);
    expect(made.description).toBeNull();
    expect(made.updatedBy).toBe("u2");
  });

  it("writes a Grade and Level as the owner does", () => {
    expect(gradeLabel({ name: "G7" }, { name: "L1" })).toBe("G7-L1");
    expect(gradeLabel({ name: "G7" }, null)).toBe("G7");
  });

  it("has a valid standard set: G1 to G8, each L1 to L4", () => {
    const grades = STANDARD_GRADES.map((standard) =>
      Grade.create({
        ...standard,
        id: standard.name,
        workspaceId: "w1",
        by: "u1",
        now: NOW,
      }),
    );
    expect(grades.map((made) => made.name)).toEqual([
      "G1",
      "G2",
      "G3",
      "G4",
      "G5",
      "G6",
      "G7",
      "G8",
    ]);
    for (const made of grades)
      expect(made.levels.map((level) => level.name)).toEqual([
        "L1",
        "L2",
        "L3",
        "L4",
      ]);
  });
});
