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
