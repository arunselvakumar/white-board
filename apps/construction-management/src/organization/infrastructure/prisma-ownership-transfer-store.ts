import { companies } from "@repo/auth/construction/server";
import type { Prisma, PrismaClient } from "@repo/construction-db";

import { recordAudit } from "@/src/shared-kernel/audit";

import type { OwnershipTransferStore } from "../application/ownership-handlers";
import type { PrismaRoleRepository } from "./prisma-role-repository";
import type { PrismaTeamMemberRepository } from "./prisma-team-member-repository";

/**
 * Moves the Employees of memberships to Roles inside `tx` (ADR CM-0062 §4).
 * The labour context writes them; the composition root hands it over.
 */
export type EmployeeRoleWriter = (
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    changes: readonly { memberId: string; roleId: string }[];
    by: string;
    now: Date;
  },
) => Promise<void>;

/**
 * Transfer ownership in one transaction (CM-907): both Team Members, the
 * Role made for the old Owner when the Company has no Admin Role, both
 * Employees' Roles (ADR CM-0062 §4), the `owner` ↔ `member` roles in
 * `identity.workspace_members`, and the audit.
 */
export class PrismaOwnershipTransferStore implements OwnershipTransferStore {
  constructor(
    private readonly db: PrismaClient,
    private readonly members: PrismaTeamMemberRepository,
    private readonly roles: PrismaRoleRepository,
    private readonly employeeRoles: EmployeeRoleWriter,
  ) {}

  async commit(
    input: Parameters<OwnershipTransferStore["commit"]>[0],
  ): Promise<void> {
    const fromUserId = input.from.userId;
    const toUserId = input.to.userId;
    if (fromUserId == null || toUserId == null)
      throw new Error("Both Team Members must be linked to a User.");
    await this.db.$transaction(async (tx) => {
      if (input.newRole != null) await this.roles.write(tx, input.newRole);
      await this.members.write(tx, input.from);
      await this.members.write(tx, input.to);
      await this.employeeRoles(tx, {
        workspaceId: input.workspaceId,
        changes: input.employeeRoles,
        by: input.by,
        now: input.now,
      });
      await companies.transferOwnership(
        { workspaceId: input.workspaceId, fromUserId, toUserId },
        tx,
      );
      for (const audit of input.audits) await recordAudit(tx, audit);
    });
  }
}
