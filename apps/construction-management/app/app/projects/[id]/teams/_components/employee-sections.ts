import type { ProjectTeamSection } from "@/src/queries/project-resources";

/** The words one Employee section of a Project's Teams uses (ADR CM-0063). */
export type EmployeeSectionInfo = {
  key: ProjectTeamSection;
  /** "Site Engineers" or "Employees": the heading, list and dialog names. */
  title: string;
  singular: string;
  /** Under the section title. */
  description: string;
  /** The Add dialog's description. */
  addDescription: string;
  /** The empty state, for someone who can add. */
  emptyAddDescription: string;
  /** The Add dialog's list when there is nobody left to tick. */
  nothingToAdd: string;
};

/** The Employee sections of a Project's Teams, in screen order (ADR CM-0063). */
export const EMPLOYEE_SECTIONS: readonly EmployeeSectionInfo[] = [
  {
    key: "site_engineers",
    title: "Site Engineers",
    singular: "Site Engineer",
    description:
      "Employees on the Site Engineer Role. Those who sign in see this Project, and only what their Role allows.",
    addDescription:
      "From the date you choose they are on this Project and its attendance sheet, and those who sign in can open it. Their other Projects stay.",
    emptyAddDescription:
      "Add the Site Engineers who run this site, from the day they start.",
    nothingToAdd:
      "No more active Site Engineers to add. Employees on the Site Engineer Role appear here.",
  },
  {
    key: "others",
    title: "Employees",
    singular: "Employee",
    description:
      "Labour and everyone else on this Project. They appear on its attendance sheet from their first day, whatever their Role.",
    addDescription:
      "From the date you choose they are on this Project and its attendance sheet. Their other Projects stay.",
    emptyAddDescription:
      "Add the Employees who work here, from the day they start.",
    nothingToAdd:
      "Every active Employee who is not a Site Engineer is on this Project already.",
  },
];
