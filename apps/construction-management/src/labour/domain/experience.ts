import {
  addDays,
  isCalendarDate,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";

/** One company an Employee worked for before joining (ADR CM-0068). */
export type PreviousExperience = {
  companyName: string;
  startDate: CalendarDate;
  /** Their last day there. */
  endDate: CalendarDate;
};

export type PreviousExperienceInput = {
  companyName: string;
  startDate: string;
  endDate: string;
};

export const MAX_EXPERIENCE = 30;
export const COMPANY_NAME_MAX = 100;

/** Days left over from whole months count as a month by this many. */
const DAYS_IN_MONTH = 30;

export type ExperienceProblem = {
  /** The row it is about, from 0; null for the list as a whole. */
  index: number | null;
  field: keyof PreviousExperienceInput | null;
  code: string;
  message: string;
};

/**
 * Checks each company: a name, a real start and end, the end on or after
 * the start and on or before the joining date, the start after the date of
 * birth. A joining date or date of birth given as null is not checked
 * against. Returned latest first.
 */
export function checkPreviousExperience(
  input: readonly PreviousExperienceInput[],
  {
    joiningDate,
    dateOfBirth,
  }: { joiningDate: CalendarDate | null; dateOfBirth: CalendarDate | null },
): { experience: PreviousExperience[]; problems: ExperienceProblem[] } {
  const problems: ExperienceProblem[] = [];
  if (input.length > MAX_EXPERIENCE)
    problems.push({
      index: null,
      field: null,
      code: "EXPERIENCE_TOO_MANY",
      message: `Add at most ${String(MAX_EXPERIENCE)} companies.`,
    });
  const experience = input.map((row, index) => {
    const problem = (
      field: keyof PreviousExperienceInput,
      code: string,
      message: string,
    ) => {
      problems.push({ index, field, code, message });
    };
    const companyName = row.companyName.trim().replace(/\s+/g, " ");
    const startDate = row.startDate.trim();
    const endDate = row.endDate.trim();
    if (companyName === "")
      problem(
        "companyName",
        "EXPERIENCE_COMPANY_REQUIRED",
        "Enter the company's name.",
      );
    else if (companyName.length > COMPANY_NAME_MAX)
      problem(
        "companyName",
        "EXPERIENCE_COMPANY_TOO_LONG",
        `The company's name must be at most ${String(COMPANY_NAME_MAX)} characters.`,
      );
    const startValid = isCalendarDate(startDate);
    if (!startValid)
      problem("startDate", "EXPERIENCE_START_INVALID", "Enter the start date.");
    else if (dateOfBirth != null && startDate <= dateOfBirth)
      problem(
        "startDate",
        "EXPERIENCE_START_INVALID",
        "The start date must be after the date of birth.",
      );
    if (!isCalendarDate(endDate))
      problem("endDate", "EXPERIENCE_END_INVALID", "Enter the end date.");
    else if (startValid && endDate < startDate)
      problem(
        "endDate",
        "EXPERIENCE_END_INVALID",
        "The end date must be on or after the start date.",
      );
    else if (joiningDate != null && endDate > joiningDate)
      problem(
        "endDate",
        "EXPERIENCE_AFTER_JOINING",
        "The end date must be on or before the joining date.",
      );
    return { companyName, startDate, endDate };
  });
  return { experience: latestFirst(experience), problems };
}

function latestFirst(
  experience: readonly PreviousExperience[],
): PreviousExperience[] {
  return [...experience].sort(
    (a, b) =>
      b.endDate.localeCompare(a.endDate) ||
      b.startDate.localeCompare(a.startDate) ||
      a.companyName.localeCompare(b.companyName),
  );
}

/**
 * Whole months from `from` to `to`, both included, and the days over. The
 * day after `to` stays a `Date`: after 9999-12-31 it is no CalendarDate.
 */
function monthsWorked(
  from: CalendarDate,
  to: CalendarDate,
): { months: number; days: number } {
  const parts = (date: CalendarDate) => date.split("-").map(Number);
  const [fromYear = 0, fromMonth = 1, fromDay = 1] = parts(from);
  const [toYear = 0, toMonth = 1, toDay = 1] = parts(to);
  const until = new Date(Date.UTC(toYear, toMonth - 1, toDay + 1));
  const months =
    (until.getUTCFullYear() - fromYear) * 12 +
    (until.getUTCMonth() + 1 - fromMonth) -
    (until.getUTCDate() < fromDay ? 1 : 0);
  // The day `months` after `from`, or the month's last when it is shorter.
  const index = fromYear * 12 + (fromMonth - 1) + months;
  const year = Math.floor(index / 12);
  const month = index % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const reached = Date.UTC(year, month, Math.min(fromDay, lastDay));
  return { months, days: (until.getTime() - reached) / 86_400_000 };
}

/**
 * The whole months worked across these periods, first and last days
 * included. Time at two companies at once counts once.
 */
export function experienceMonths(
  periods: readonly Pick<PreviousExperience, "startDate" | "endDate">[],
): number {
  const merged: { startDate: CalendarDate; endDate: CalendarDate }[] = [];
  for (const { startDate, endDate } of [...periods].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  )) {
    const last = merged.at(-1);
    if (last == null || addDays(startDate, -1) > last.endDate)
      merged.push({ startDate, endDate });
    else if (endDate > last.endDate) last.endDate = endDate;
  }
  let months = 0;
  let days = 0;
  for (const period of merged) {
    const worked = monthsWorked(period.startDate, period.endDate);
    months += worked.months;
    days += worked.days;
  }
  return months + Math.floor(days / DAYS_IN_MONTH);
}

/**
 * An Employee's total experience before joining, in whole months: from
 * their companies' dates, else the years typed for them; null when neither
 * is known.
 */
export function totalExperienceMonths(details: {
  previousExperience: readonly PreviousExperience[];
  experienceYears: number | null;
}): number | null {
  if (details.previousExperience.length > 0)
    return experienceMonths(details.previousExperience);
  return details.experienceYears == null ? null : details.experienceYears * 12;
}
