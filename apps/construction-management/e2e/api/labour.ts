import type { ApiClient } from "./ApiClient";
import { todayInIndia } from "./dates";
import { lookupId } from "./masters";
import { roleId } from "./organization";

export { todayInIndia } from "./dates";
import { unique } from "./session";

const LABOUR = "/api/construction/labour";

/**
 * A daily-wage Employee on `projectId` (or on no Project), working every day
 * of the week, on the Labour Role (Project and Execution) unless `role` names
 * another (ADR CM-0055).
 */
export async function createEmployee(
  api: ApiClient,
  input: {
    projectId: string | null;
    /** More Projects, for someone on several. */
    alsoOn?: string[];
    name?: string;
    wagePerDayRupees?: number;
    joiningDate?: string;
    /** A Role's name: "Labour" when left out. */
    role?: string;
    /** Names of Roles held besides it (ADR CM-0070). */
    otherRoles?: string[];
  },
): Promise<{ id: string; name: string }> {
  const name = input.name ?? unique("Ravi Kumar");
  const created = await api.post<{ item?: { id: string }; id?: string }>(
    `${LABOUR}/employees`,
    {
      name,
      roleId: await roleId(api, input.role ?? "Labour"),
      additionalRoleIds: await Promise.all(
        (input.otherRoles ?? []).map((role) => roleId(api, role)),
      ),
      joiningDate: input.joiningDate ?? todayInIndia(-30),
      wageType: "daily",
      wagePerDay: (input.wagePerDayRupees ?? 800) * 100,
      overtimeWagePerHour: 0,
      weeklyHolidays: [],
      projectIds: [
        ...(input.projectId == null ? [] : [input.projectId]),
        ...(input.alsoOn ?? []),
      ],
    },
  );
  return { id: created.item?.id ?? created.id ?? "", name };
}

/** Marks Employees present (or another status) on `date` on the Project. */
export async function markEmployeeAttendance(
  api: ApiClient,
  input: {
    projectId: string;
    date: string;
    employeeIds: string[];
    status?: "present" | "half_day" | "absent";
  },
): Promise<void> {
  await api.post(`${LABOUR}/attendance/labour/mark`, {
    projectId: input.projectId,
    date: input.date,
    marks: input.employeeIds.map((employeeId) => ({
      employeeId,
      status: input.status ?? "present",
    })),
  });
}

/** A Vendor with one shift that supplies Masons at ₹900 a day. */
export async function createVendor(
  api: ApiClient,
  input: { projectIds?: string[]; name?: string } = {},
): Promise<{ id: string; name: string }> {
  const name = input.name ?? unique("Lakshmi Labour Contractors");
  const created = await api.post<{ id: string }>(`${LABOUR}/vendors`, {
    name,
    joiningDate: todayInIndia(-30),
    projectIds: input.projectIds ?? [],
    shifts: [
      {
        name: "Day",
        rates: [
          {
            labourCategoryId: await lookupId(api, "labour-categories", "Mason"),
            ratePerDay: 900_00,
            overtimePerHour: 100_00,
          },
        ],
      },
    ],
  });
  return { id: created.id, name };
}
