import { describe, expect, it } from "vitest";

import { formatDayTime, formatMinutes, periodRange } from "./attendance-period";

const NONE = { from: null, to: null };

describe("periodRange", () => {
  it("covers each period up to today", () => {
    // A Tuesday.
    const today = "2026-12-15";
    expect(periodRange("today", today, NONE)).toEqual({
      from: today,
      to: today,
    });
    expect(periodRange("yesterday", today, NONE)).toEqual({
      from: "2026-12-14",
      to: "2026-12-14",
    });
    expect(periodRange("week", today, NONE).from).toBe("2026-12-14");
    expect(periodRange("month", today, NONE).from).toBe("2026-12-01");
    expect(periodRange("year", today, NONE).from).toBe("2026-01-01");
  });

  it("begins a week on Monday, on a Monday and on a Sunday", () => {
    expect(periodRange("week", "2026-12-14", NONE).from).toBe("2026-12-14");
    expect(periodRange("week", "2026-12-20", NONE).from).toBe("2026-12-14");
    // Across a month and a year.
    expect(periodRange("week", "2027-01-01", NONE).from).toBe("2026-12-28");
  });

  it("reads a custom range back to front, and with an end missing", () => {
    const today = "2026-12-15";
    expect(
      periodRange("custom", today, { from: "2026-12-10", to: "2026-12-01" }),
    ).toEqual({ from: "2026-12-01", to: "2026-12-10" });
    expect(
      periodRange("custom", today, { from: "2026-12-10", to: null }),
    ).toEqual({ from: "2026-12-10", to: "2026-12-10" });
    expect(periodRange("custom", today, NONE)).toEqual({
      from: today,
      to: today,
    });
  });
});

describe("times", () => {
  it("writes a clock time and a duration as people say them", () => {
    expect(formatDayTime("08:24")).toBe("8:24 am");
    expect(formatDayTime("00:05")).toBe("12:05 am");
    expect(formatDayTime("12:00")).toBe("12:00 pm");
    expect(formatDayTime("18:57")).toBe("6:57 pm");
    expect(formatMinutes(633)).toBe("10h 33m");
    expect(formatMinutes(59)).toBe("0h 59m");
  });
});
