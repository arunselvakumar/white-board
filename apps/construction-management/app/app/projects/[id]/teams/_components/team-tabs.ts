import {
  ALL_ROLES,
  OTHER_ROLES,
  type ProjectResources,
  type ProjectTeamRole,
} from "@/src/queries/project-resources";

/** The tabs of a Project's Teams, `?tab=` (ADR CM-0067). */
export const TEAM_TABS = [
  "employees",
  "contractors",
  "suppliers",
  "vendors",
] as const;
export type TeamTab = (typeof TEAM_TABS)[number];

type ProjectTeam = ProjectResources["employees"];

/** One tab of the Employees on a Project's Teams, and the words it uses. */
export type RoleTab = {
  /** `all`, `other` or the Role's id; `?role=` in the address. */
  key: ProjectTeamRole;
  /** On the tab: "All", the Role's name as the Company wrote it, "Other". */
  label: string;
  /** The list's, search's and dialog's name: "Employees", "Labour". */
  title: string;
  total: number;
  labourCategories: ProjectTeam["labourCategories"];
  /** Under the tabs. */
  description: string;
  /** The Add dialog's description. */
  addDescription: string;
  /** The empty state, for someone who can add. */
  emptyAddDescription: string;
  /** The Add dialog's list when there is nobody left to tick. */
  nothingToAdd: string;
};

const ADD_DESCRIPTION =
  "From the date you choose they are on this Project and its attendance sheet, and those who sign in can open it. Their other Projects stay.";

/**
 * All, a tab for each Role the Company has under Project and Execution
 * (ADR CM-0067), and Other while someone here is on a Role outside it.
 */
export function roleTabs(team: ProjectTeam): RoleTab[] {
  return [
    {
      key: ALL_ROLES,
      label: "All",
      title: "Employees",
      total: team.total,
      labourCategories: team.labourCategories,
      description:
        "Everyone on this Project. They appear on its attendance sheet from their first day, whatever their Role.",
      addDescription: ADD_DESCRIPTION,
      emptyAddDescription:
        "Add the Employees who work here, from the day they start.",
      nothingToAdd: "Every active Employee is on this Project already.",
    },
    ...team.roles.map((role) => ({
      key: role.id,
      label: role.name,
      title: role.name,
      total: role.total,
      labourCategories: role.labourCategories,
      description: `Employees on the ${role.name} Role. Those who sign in see this Project, and only what their Role allows.`,
      addDescription: ADD_DESCRIPTION,
      emptyAddDescription: `Add Employees on the ${role.name} Role, from the day they start.`,
      nothingToAdd: `No more active Employees on the ${role.name} Role. An Employee's Role is set in Human Resources → Staff → Employees.`,
    })),
    ...(team.other.total === 0
      ? []
      : [
          {
            key: OTHER_ROLES,
            label: "Other",
            title: "Other Employees",
            total: team.other.total,
            labourCategories: team.other.labourCategories,
            description:
              "Employees whose Role is not under Project and Execution. They appear on the attendance sheet like everyone here.",
            addDescription: ADD_DESCRIPTION,
            emptyAddDescription:
              "Add the Employees who work here, from the day they start.",
            nothingToAdd: "No more active Employees on other Roles.",
          },
        ]),
  ];
}

/**
 * The tab the address asks for. All when it names none, or one that is gone:
 * its Role left the Department, or nobody is left under Other.
 */
export function pickRoleTab(
  tabs: readonly RoleTab[],
  role: string | null,
): RoleTab {
  const picked = tabs.find((tab) => tab.key === role) ?? tabs[0];
  if (picked == null) throw new Error("A Project's Teams always has All");
  return picked;
}
