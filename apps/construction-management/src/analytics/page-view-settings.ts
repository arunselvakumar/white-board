/** What a page view says about the Company, in bands (ADR CM-0081 §2). */
export type PageViewFacts = {
  company_id: string;
  role: string;
  release: string;
  /** The plan's code; `none` before the Company's first plan. */
  plan: string;
  /** `2026-12`. */
  company_created_month: string;
  company_employees: string;
  company_projects: string;
};

/** What the browser needs to send page views; null when it must not. */
export type PageViewSettings = {
  token: string;
  userId: string;
  facts: PageViewFacts;
};

type Band = { upTo: number; name: string };

const EMPLOYEE_BANDS: readonly Band[] = [
  { upTo: 10, name: "1-10" },
  { upTo: 50, name: "11-50" },
  { upTo: 200, name: "51-200" },
  { upTo: Infinity, name: "over 200" },
];

const PROJECT_BANDS: readonly Band[] = [
  { upTo: 1, name: "1" },
  { upTo: 5, name: "2-5" },
  { upTo: 20, name: "6-20" },
  { upTo: Infinity, name: "over 20" },
];

function bandOf(bands: readonly Band[], count: number): string {
  if (count === 0) return "0";
  return bands.find(({ upTo }) => count <= upTo)?.name ?? "0";
}

export const employeeBand = (count: number) => bandOf(EMPLOYEE_BANDS, count);
export const projectBand = (count: number) => bandOf(PROJECT_BANDS, count);
