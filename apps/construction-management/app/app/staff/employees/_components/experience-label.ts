import type { TotalExperience } from "@/src/labour/domain/experience";

/** Whole months as people say them: "4 years 2 months", "8 months". */
export function experienceLabel(totalMonths: number): string {
  if (totalMonths === 0) return "Less than a month";
  const count = (value: number, unit: string) =>
    value === 0 ? [] : [`${String(value)} ${unit}${value === 1 ? "" : "s"}`];
  return [
    ...count(Math.floor(totalMonths / 12), "year"),
    ...count(totalMonths % 12, "month"),
  ].join(" ");
}

/**
 * The total as the Experience card says it (ADR CM-0075): "9 years (6 years
 * before joining, 3 years here)"; null when nothing is known. One part alone
 * is only named.
 */
export function totalExperienceLabel({
  before,
  here,
  total,
}: TotalExperience): string | null {
  if (total == null) return null;
  if (here == null) return `${experienceLabel(total)} before joining`;
  if (before == null || before === 0) return `${experienceLabel(total)} here`;
  if (here === 0) return `${experienceLabel(total)} before joining`;
  return `${experienceLabel(total)} (${experienceLabel(before)} before joining, ${experienceLabel(here)} here)`;
}
