/**
 * The starting set behind "Add standard grades" (ADR CM-0056 §1): eight
 * Grades from senior management to helper, four Levels each by experience.
 */
const LEVELS = ["L1", "L2", "L3", "L4"] as const;

const SET: readonly [
  name: string,
  description: string,
  experience: readonly [string, string, string, string],
][] = [
  [
    "G1",
    "Senior management",
    ["10 to 15 years", "15 to 20 years", "20 to 25 years", "25+ years"],
  ],
  [
    "G2",
    "Project head or manager",
    ["7 to 10 years", "10 to 13 years", "13 to 16 years", "16+ years"],
  ],
  [
    "G3",
    "Senior engineer",
    ["4 to 6 years", "6 to 8 years", "8 to 10 years", "10+ years"],
  ],
  [
    "G4",
    "Engineer",
    ["2 to 3 years", "3 to 5 years", "5 to 7 years", "7+ years"],
  ],
  [
    "G5",
    "Trainee or junior staff",
    ["Under 1 year", "1 to 2 years", "2 to 4 years", "4+ years"],
  ],
  [
    "G6",
    "Supervisor or foreman",
    ["2 to 3 years", "3 to 5 years", "5 to 7 years", "7+ years"],
  ],
  [
    "G7",
    "Skilled worker",
    ["Under 1 year", "1 to 2 years", "2 to 4 years", "4+ years"],
  ],
  [
    "G8",
    "Helper",
    ["Under 1 year", "1 to 2 years", "2 to 4 years", "4+ years"],
  ],
];

export const STANDARD_GRADES = SET.map(([name, description, experience]) => ({
  name,
  description,
  levels: LEVELS.map((level, index) => ({
    name: level,
    experience: experience[index] ?? null,
  })),
}));
