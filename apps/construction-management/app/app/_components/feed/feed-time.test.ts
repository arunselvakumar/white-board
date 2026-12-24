import { describe, expect, it } from "vitest";

import { dayHeading, minutesBetween, timeOn, timeRange } from "./feed-time";

const INDIA = "Asia/Kolkata";
const NOW = new Date("2026-12-24T10:00:00Z");

describe("the Feed's days and times", () => {
  it("names today and yesterday, and older days by their weekday", () => {
    expect(dayHeading("2026-12-24", INDIA, NOW)).toEqual({
      name: "Today",
      date: "Thursday 24 December",
    });
    expect(dayHeading("2026-12-23", INDIA, NOW).name).toBe("Yesterday");
    expect(dayHeading("2026-12-20", INDIA, NOW)).toEqual({
      name: "Sunday 20 December",
      date: null,
    });
    expect(dayHeading("2025-12-20", INDIA, NOW).name).toBe(
      "Saturday 20 December 2025",
    );
  });

  it("goes by the Company's day, not the browser's", () => {
    const lateEvening = new Date("2026-12-23T19:00:00Z");
    expect(dayHeading("2026-12-24", INDIA, lateEvening).name).toBe("Today");
  });

  it("adds the day to a time recorded on another one", () => {
    const at = "2026-12-24T04:12:00Z";
    expect(timeOn(at, "2026-12-24", INDIA)).toBe("9:42 am");
    expect(timeOn(at, "2026-12-20", INDIA)).toBe("24 Dec, 9:42 am");
  });

  it("writes a stretch of time once", () => {
    const at = (time: string) => `2026-12-24T${time}:00Z`;
    expect(timeRange(at("02:28"), at("03:01"), INDIA)).toBe("7:58 to 8:31 am");
    expect(timeRange(at("06:00"), at("07:00"), INDIA)).toBe(
      "11:30 am to 12:30 pm",
    );
    expect(timeRange(at("06:00"), at("06:00"), INDIA)).toBe("11:30 am");
    expect(minutesBetween(at("06:00"), at("06:02"))).toBe("in 2 minutes");
    expect(minutesBetween(at("06:00"), at("06:00"))).toBe("in 1 minute");
  });
});
