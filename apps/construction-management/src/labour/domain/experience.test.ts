import { describe, expect, it } from "vitest";

import {
  checkPreviousExperience,
  experienceBeforeJoiningMonths,
  experienceHereMonths,
  experienceMonths,
  leavingDateProblem,
  totalExperience,
  type PreviousExperienceInput,
} from "./experience";

const at = (startDate: string, endDate: string) => ({ startDate, endDate });

const LIMITS = { joiningDate: "2026-04-01", dateOfBirth: "1990-04-01" };

const SRI_BALAJI: PreviousExperienceInput = {
  companyName: " Sri  Balaji Constructions ",
  startDate: "2018-01-01",
  endDate: "2020-12-31",
};

describe("experienceMonths", () => {
  it("counts the first and the last day", () => {
    expect(experienceMonths([at("2020-01-01", "2021-12-31")])).toBe(24);
    expect(experienceMonths([at("2020-01-15", "2020-02-14")])).toBe(1);
    expect(experienceMonths([at("2020-01-15", "2020-02-12")])).toBe(0);
    expect(experienceMonths([at("2020-01-01", "2020-01-01")])).toBe(0);
  });

  it("handles months of different lengths", () => {
    expect(experienceMonths([at("2020-02-01", "2020-02-29")])).toBe(1);
    expect(experienceMonths([at("2021-01-31", "2021-02-28")])).toBe(1);
    expect(experienceMonths([at("2019-12-01", "2020-01-31")])).toBe(2);
  });

  it("takes the last date there is", () => {
    expect(experienceMonths([at("9999-01-01", "9999-12-31")])).toBe(12);
    expect(
      experienceMonths([
        at("9999-01-01", "9999-12-31"),
        at("9998-07-01", "9998-12-31"),
      ]),
    ).toBe(18);
  });

  it("adds separate periods, their spare days together", () => {
    expect(
      experienceMonths([
        at("2022-01-01", "2022-06-30"),
        at("2018-01-01", "2018-12-31"),
      ]),
    ).toBe(18);
    // 15 days and 15 days.
    expect(
      experienceMonths([
        at("2020-01-01", "2020-01-15"),
        at("2021-01-01", "2021-01-15"),
      ]),
    ).toBe(1);
  });

  it("counts time at two companies at once only once", () => {
    expect(
      experienceMonths([
        at("2020-01-01", "2020-12-31"),
        at("2020-07-01", "2021-06-30"),
        at("2020-03-01", "2020-04-30"),
      ]),
    ).toBe(18);
  });
});

describe("experienceBeforeJoiningMonths", () => {
  it("is from the companies, else the years typed, else unknown", () => {
    const previousExperience = [
      { companyName: "Sri Balaji", ...at("2020-01-01", "2020-12-31") },
    ];
    expect(
      experienceBeforeJoiningMonths({
        previousExperience,
        experienceYears: null,
      }),
    ).toBe(12);
    expect(
      experienceBeforeJoiningMonths({
        previousExperience: [],
        experienceYears: 6,
      }),
    ).toBe(72);
    expect(
      experienceBeforeJoiningMonths({
        previousExperience: [],
        experienceYears: null,
      }),
    ).toBeNull();
  });
});

describe("experience with the Company (ADR CM-0075)", () => {
  const active = {
    joiningDate: "2023-12-24",
    isActive: true,
    leavingDate: null,
  };
  const left = { ...active, isActive: false, leavingDate: "2025-12-23" };

  it("grows with today while they are Active", () => {
    expect(experienceHereMonths(active, "2023-12-24")).toBe(0);
    expect(experienceHereMonths(active, "2024-12-23")).toBe(12);
    expect(experienceHereMonths(active, "2026-12-23")).toBe(36);
  });

  it("is 0 before they join", () => {
    expect(experienceHereMonths(active, "2023-12-23")).toBe(0);
    expect(
      experienceHereMonths(
        { ...left, joiningDate: "2027-01-01", leavingDate: "2027-01-01" },
        "2026-12-23",
      ),
    ).toBe(0);
  });

  it("stops on the leaving date, and is unknown without one", () => {
    expect(experienceHereMonths(left, "2025-12-23")).toBe(24);
    expect(experienceHereMonths(left, "2030-01-01")).toBe(24);
    expect(
      experienceHereMonths({ ...left, leavingDate: null }, "2030-01-01"),
    ).toBeNull();
  });

  it("adds the parts that are known", () => {
    const typed = { previousExperience: [], experienceYears: 6 };
    const unknown = { previousExperience: [], experienceYears: null };
    const gone = { ...left, leavingDate: null };
    expect(totalExperience(typed, active, "2026-12-23")).toEqual({
      before: 72,
      here: 36,
      total: 108,
    });
    expect(totalExperience(unknown, active, "2026-12-23").total).toBe(36);
    expect(totalExperience(typed, gone, "2026-12-23").total).toBe(72);
    expect(totalExperience(unknown, gone, "2026-12-23").total).toBeNull();
  });
});

describe("leavingDateProblem", () => {
  const limits = { joiningDate: "2026-04-01", today: "2026-12-23" };

  it("takes a day from the joining date to today", () => {
    expect(leavingDateProblem("2026-04-01", limits)).toBeNull();
    expect(leavingDateProblem("2026-12-23", limits)).toBeNull();
    expect(leavingDateProblem("2026-03-31", limits)).toMatch(/joining date/);
    expect(leavingDateProblem("2026-12-24", limits)).toMatch(/after today/);
    expect(leavingDateProblem("2026-02-30", limits)).toMatch(/Enter/);
    expect(leavingDateProblem("", limits)).toMatch(/Enter/);
  });

  it("takes only the joining date of someone who has not come yet", () => {
    const ahead = { joiningDate: "2027-01-10", today: "2026-12-23" };
    expect(leavingDateProblem("2027-01-10", ahead)).toBeNull();
    expect(leavingDateProblem("2027-01-11", ahead)).toMatch(/after today/);
    expect(leavingDateProblem("2026-12-23", ahead)).toMatch(/joining date/);
  });
});

describe("checkPreviousExperience", () => {
  const codes = (
    row: Partial<PreviousExperienceInput>,
    limits: Parameters<typeof checkPreviousExperience>[1] = LIMITS,
  ) =>
    checkPreviousExperience([{ ...SRI_BALAJI, ...row }], limits).problems.map(
      ({ index, field, code }) => [index, field, code],
    );

  it("tidies names and puts the latest first", () => {
    const { experience, problems } = checkPreviousExperience(
      [
        SRI_BALAJI,
        {
          companyName: "KCP Infra",
          startDate: "2021-01-01",
          endDate: "2026-04-01",
        },
      ],
      LIMITS,
    );
    expect(problems).toEqual([]);
    expect(experience.map((row) => row.companyName)).toEqual([
      "KCP Infra",
      "Sri Balaji Constructions",
    ]);
  });

  it("names the row and the field of each problem", () => {
    expect(codes({ companyName: "  " })).toEqual([
      [0, "companyName", "EXPERIENCE_COMPANY_REQUIRED"],
    ]);
    expect(codes({ companyName: "x".repeat(101) })).toEqual([
      [0, "companyName", "EXPERIENCE_COMPANY_TOO_LONG"],
    ]);
    expect(codes({ startDate: "2018-02-30" })).toEqual([
      [0, "startDate", "EXPERIENCE_START_INVALID"],
    ]);
    expect(codes({ startDate: "1990-04-01" })).toEqual([
      [0, "startDate", "EXPERIENCE_START_INVALID"],
    ]);
    expect(codes({ endDate: "" })).toEqual([
      [0, "endDate", "EXPERIENCE_END_INVALID"],
    ]);
    expect(codes({ endDate: "2017-12-31" })).toEqual([
      [0, "endDate", "EXPERIENCE_END_INVALID"],
    ]);
    expect(codes({ endDate: "2026-04-02" })).toEqual([
      [0, "endDate", "EXPERIENCE_AFTER_JOINING"],
    ]);
    expect(
      codes(
        { startDate: "1980-01-01", endDate: "2030-01-01" },
        { joiningDate: null, dateOfBirth: null },
      ),
    ).toEqual([]);
  });

  it("takes at most 30 companies", () => {
    const { problems } = checkPreviousExperience(
      Array.from({ length: 31 }, () => SRI_BALAJI),
      LIMITS,
    );
    expect(problems.map(({ code }) => code)).toEqual(["EXPERIENCE_TOO_MANY"]);
  });
});
