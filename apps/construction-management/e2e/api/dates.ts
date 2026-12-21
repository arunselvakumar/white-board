/** Today in India, `YYYY-MM-DD`, moved by `offsetDays` (the app's dates are the Company's). */
export function todayInIndia(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    now,
  );
}

/** The next Monday after today (a working day in the default HRMS week). */
export function nextMonday(weeksAhead = 1): string {
  const today = new Date(`${todayInIndia()}T00:00:00Z`);
  const daysToMonday =
    ((8 - today.getUTCDay()) % 7 || 7) + (weeksAhead - 1) * 7;
  return todayInIndia(daysToMonday);
}

/**
 * A Monday for `days` days of leave that stay in this calendar year, the
 * default leave year whose balances the tests credit. It is the
 * `weeksAhead`-th Monday after today, moved back a week at a time near the
 * year's end, when that Monday is this week's or an earlier one (a new
 * Company does not limit back-dated leave).
 */
export function mondayInThisLeaveYear(weeksAhead = 1, days = 1): string {
  const year = todayInIndia().slice(0, 4);
  let from = nextMonday(weeksAhead);
  while (addDays(from, days - 1).slice(0, 4) !== year) from = addDays(from, -7);
  return from;
}

/** `YYYY-MM-DD` plus `days`. */
export function addDays(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}
