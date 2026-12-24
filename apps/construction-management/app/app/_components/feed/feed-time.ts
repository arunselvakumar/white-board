import { formatTime } from "@/app/app/_components/check-in/check-in-format";

const days = new Map<string, Intl.DateTimeFormat>();

/** The calendar day of an instant in a time zone, `YYYY-MM-DD`. */
export function dayOf(at: Date | string, timeZone: string): string {
  let format = days.get(timeZone);
  if (format == null) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    days.set(timeZone, format);
  }
  return format.format(new Date(at));
}

function daysBefore(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) - days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/**
 * The parts one after the other. Written whole, the server and the browser
 * put commas in different places, and React then finds two texts.
 */
function written(
  date: string,
  ...parts: readonly Intl.DateTimeFormatOptions[]
): string {
  const at = new Date(`${date}T00:00:00Z`);
  return parts
    .map((part) =>
      new Intl.DateTimeFormat("en-IN", { ...part, timeZone: "UTC" }).format(at),
    )
    .join(" ");
}

function inOtherYear(
  date: string,
  today: string,
): Intl.DateTimeFormatOptions[] {
  return date.slice(0, 4) === today.slice(0, 4) ? [] : [{ year: "numeric" }];
}

/** "Today" and its date; an older day by its weekday. */
export function dayHeading(
  date: string,
  timeZone: string,
  now = new Date(),
): { name: string; date: string | null } {
  const today = dayOf(now, timeZone);
  const long = written(
    date,
    { weekday: "long" },
    { day: "numeric" },
    { month: "long" },
    ...inOtherYear(date, today),
  );
  if (date === today) return { name: "Today", date: long };
  if (date === daysBefore(today, 1)) return { name: "Yesterday", date: long };
  return { name: long, date: null };
}

/** A calendar day short: "24 Dec", with the year when it is not this one. */
export function shortDay(
  date: string,
  timeZone: string,
  now = new Date(),
): string {
  return written(
    date,
    { day: "numeric" },
    { month: "short" },
    ...inOtherYear(date, dayOf(now, timeZone)),
  );
}

/** "4:12 pm", with the day when it is not the one it is listed under. */
export function timeOn(
  at: string,
  date: string | null,
  timeZone: string,
): string {
  const day = dayOf(at, timeZone);
  const time = formatTime(at, timeZone);
  return day === date ? time : `${shortDay(day, timeZone)}, ${time}`;
}

/** "7:58 to 8:31 am": the first and the last of a group. */
export function timeRange(
  first: string,
  last: string,
  timeZone: string,
): string {
  const from = formatTime(first, timeZone);
  const to = formatTime(last, timeZone);
  if (from === to) return to;
  const sameHalf = from.slice(-2) === to.slice(-2);
  return `${sameHalf ? from.slice(0, -3) : from} to ${to}`;
}

/** "in 2 minutes", for the same record changed several times. */
export function minutesBetween(first: string, last: string): string {
  const minutes = Math.max(
    1,
    Math.round((Date.parse(last) - Date.parse(first)) / 60_000),
  );
  return minutes === 1 ? "in 1 minute" : `in ${String(minutes)} minutes`;
}
