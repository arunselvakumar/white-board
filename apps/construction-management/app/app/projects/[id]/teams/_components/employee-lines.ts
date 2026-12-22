import { formatCalendarDate } from "@/app/app/_components/projects/project-status";

/**
 * "Labour · E-001 · Mason": their Role, Employee Id and Labour Category.
 * Without `showRole`, in a list of one Role, "E-001 · Mason".
 */
export function employeeDetail(
  employee: {
    role: { name: string };
    employeeCode: string | null;
    labourCategory: { name: string } | null;
  },
  { showRole = true }: { showRole?: boolean } = {},
): string {
  return [
    showRole ? employee.role.name : null,
    employee.employeeCode,
    employee.labourCategory?.name,
  ]
    .filter((part): part is string => part != null && part !== "")
    .join(" · ");
}

/** "Since 2 Mar 2026". */
export function sinceLabel(since: string): string {
  return `Since ${formatCalendarDate(since)}`;
}
