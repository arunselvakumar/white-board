import {
  prisma as defaultPrisma,
  type PrismaClient,
} from "@repo/construction-db";

import { createPartyFiles } from "@/src/labour/infrastructure/create-employee-handlers";
import {
  employeesOfMembers,
  followProfile,
  insertOwnerEmployee,
  setMemberEmployeeRoles,
} from "@/src/labour/infrastructure/prisma-member-employees";
import type { ProfileEmployees } from "@/src/organization/application/my-profile-handlers";
import type { MembershipEmployees } from "@/src/organization/application/ownership-handlers";
import type { OwnerEmployeeWriter } from "@/src/organization/infrastructure/prisma-new-company-store";
import type { EmployeeRoleWriter } from "@/src/organization/infrastructure/prisma-ownership-transfer-store";
import type { ObjectStorage } from "@/src/shared-kernel/files";

// Every sign-in membership belongs to an Employee (ADR CM-0062). What the
// organization context does to a membership on its own (creating a
// Company, transferring ownership, My Profile) reaches the Employee
// through these, written by the labour context.

/** The Owner's Employee, in the new Company's transaction (ADR CM-0062 §4). */
export const ownerEmployeeWriter: OwnerEmployeeWriter = insertOwnerEmployee;

/** Both Employees' Roles, in the ownership transfer's transaction. */
export const employeeRoleWriter: EmployeeRoleWriter = setMemberEmployeeRoles;

/** The Employees of memberships, for ownership transfer. */
export function membershipEmployees(
  db: PrismaClient = defaultPrisma,
): MembershipEmployees {
  return {
    ofMembers: (workspaceId, memberIds) =>
      employeesOfMembers(db, workspaceId, memberIds),
  };
}

/** My Profile's changes, written to the person's Employee (ADR CM-0062 §2). */
export function profileEmployees(deps?: {
  prisma?: PrismaClient;
  storage?: ObjectStorage;
}): ProfileEmployees {
  const db = deps?.prisma ?? defaultPrisma;
  const files = createPartyFiles({ prisma: db, storage: deps?.storage });
  const employeeOf = async (workspaceId: string, memberId: string) =>
    (await employeesOfMembers(db, workspaceId, [memberId])).get(memberId) ??
    null;
  return {
    async followDetails(input) {
      await followProfile(db, input);
    },
    async setPhoto(input) {
      const employee = await employeeOf(input.workspaceId, input.memberId);
      if (employee == null) return;
      await files.setPhoto({
        workspaceId: input.workspaceId,
        ownerType: "employee",
        ownerId: employee.id,
        bytes: input.bytes,
        contentType: input.contentType,
        by: input.by,
      });
    },
    async removePhoto(input) {
      const employee = await employeeOf(input.workspaceId, input.memberId);
      if (employee == null) return;
      await files.removePhoto({
        workspaceId: input.workspaceId,
        ownerType: "employee",
        ownerId: employee.id,
        by: input.by,
      });
    },
  };
}
