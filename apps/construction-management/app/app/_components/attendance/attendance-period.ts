import { orderedRange } from "@/app/app/_components/activity/activity-search-params";

/** Today on this device, `YYYY-MM-DD`. */
export function localToday(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function shiftDate(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/** The periods of the attendance list (ADR CM-0058), in order. */
export const ATTENDANCE_PERIODS = [
  "today",
  "yesterday",
  "week",
  "month",
  "year",
  "custom",
] as const;

export type AttendancePeriod = (typeof ATTENDANCE_PERIODS)[number];

export const PERIOD_LABELS: Record<AttendancePeriod, string> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "This Week",
  month: "This Month",
  year: "This Year",
  custom: "Custom Range",
};

/**
 * The dates a period covers, up to today: a week begins on Monday. A custom
 * range without one of its ends is the other end's date, and today without
 * either.
 */
export function periodRange(
  period: AttendancePeriod,
  today: string,
  custom: { from: string | null; to: string | null },
): { from: string; to: string } {
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const date = shiftDate(today, -1);
      return { from: date, to: date };
    }
    case "week": {
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
      return { from: shiftDate(today, -((weekday + 6) % 7)), to: today };
    }
    case "month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "year":
      return { from: `${today.slice(0, 5)}01-01`, to: today };
    case "custom": {
      const { from, to } = orderedRange(custom.from, custom.to);
      return { from: from ?? to ?? today, to: to ?? from ?? today };
    }
  }
}

/** `08:24` as `8:24 am`. */
export function formatDayTime(time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const half = hour < 12 ? "am" : "pm";
  return `${String(hour % 12 === 0 ? 12 : hour % 12)}:${String(minute).padStart(2, "0")} ${half}`;
}

/** `10h 33m`. */
export function formatMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, "0")}m`;
}

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const WEEKDAY = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  timeZone: "UTC",
});

/** `15 Dec 2026` and `Tue`. */
export function formatListDate(date: string): { day: string; weekday: string } {
  const at = new Date(`${date}T00:00:00Z`);
  return { day: DATE.format(at), weekday: WEEKDAY.format(at) };
}
