import type {
  CheckInActivityRow,
  LabourActivitySource,
} from "@/src/labour/application/labour-activity-ports";
import { can, type MemberAccess } from "@/src/shared-kernel/access";

/** Opens an Employee's page (the Employees menu, key `masters.labours`). */
const PEOPLE_MENU = "masters.labours";
/** Opens a Vendor's page. */
const VENDORS_MENU = "masters.vendors";

type CheckInPersonKind = CheckInActivityRow["person"]["kind"];

/** Shown for a person whose row is gone. */
const DELETED_PERSON: Record<CheckInPersonKind, string> = {
  employee: "Deleted Employee",
  vendor: "Deleted Vendor",
};

/** Who a check-in entry names (ADR CM-0044 §2). */
export type ActivityCheckInPerson = {
  kind: CheckInPersonKind;
  id: string;
  name: string;
  /** An Employee's Role name, or "Vendor". */
  role: string | null;
  /** The viewer may open their page, and they were not deleted. */
  canOpen: boolean;
  /** Their sign-in's User id; null for a Vendor or without a sign-in. */
  userId: string | null;
};

export type ActivityEmployeePerson = {
  id: string;
  name: string;
  employeeCode: string | null;
  /** The Employee's Role name (ADR CM-0055 §5). */
  role: string | null;
  /** The viewer may open their page, and they were not deleted. */
  canOpen: boolean;
};

export type ActivityPeople = {
  /** An entry's Employees, by name. */
  employees(ids: readonly string[]): ActivityEmployeePerson[];
  checkInPerson(ref: CheckInActivityRow["person"]): ActivityCheckInPerson;
};

/** Names the people of a page and says whose pages the viewer may open. */
export async function resolvePeople(
  labour: Pick<LabourActivitySource, "employees" | "checkInPeople">,
  access: MemberAccess,
  employeeIds: readonly string[],
  checkInRefs: readonly CheckInActivityRow["person"][],
): Promise<ActivityPeople> {
  const [employees, checkInPeople] = await Promise.all([
    labour.employees(access.workspaceId, employeeIds),
    labour.checkInPeople(access.workspaceId, checkInRefs),
  ]);
  const mayOpen: Record<CheckInPersonKind, boolean> = {
    employee: can(access, PEOPLE_MENU, "read"),
    vendor: can(access, VENDORS_MENU, "read"),
  };
  return {
    employees: (ids) =>
      ids
        .map((id): ActivityEmployeePerson => {
          const found = employees.get(id);
          return {
            id,
            name: found?.name ?? DELETED_PERSON.employee,
            employeeCode: found?.employeeCode ?? null,
            role: found?.role ?? null,
            canOpen: mayOpen.employee && found != null && !found.deleted,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)),
    checkInPerson: (ref) => {
      const found = checkInPeople.get(`${ref.kind}:${ref.id}`);
      return {
        kind: ref.kind,
        id: ref.id,
        name: found?.name ?? DELETED_PERSON[ref.kind],
        role: found?.role ?? null,
        canOpen: mayOpen[ref.kind] && found != null && !found.deleted,
        userId: found?.userId ?? null,
      };
    },
  };
}
