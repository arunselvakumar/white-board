import { PermissionSet } from "@/src/shared-kernel/access";
import type { VerifyActionCodeInput } from "@/src/shared-kernel/action-codes";
import type { AuditEvent } from "@/src/shared-kernel/audit";
import {
  conflict,
  forbidden,
  notFound,
} from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";

import { Role } from "../domain/role";
import type { RoleRepository } from "../domain/role-repository";
import type { TeamMember } from "../domain/team-member";
import type { TeamMemberRepository } from "../domain/team-member-repository";

/** Checks and uses a code the User was sent (`src/shared-kernel/action-codes`). */
export type ActionCodeCheck = (input: VerifyActionCodeInput) => Promise<void>;

/** The Role the old Owner gets (ADR CM-0030). */
export const ADMIN_ROLE = "Admin";

/**
 * Writes both Team Members (and a Role made for the old Owner), moves
 * their Employees' Roles, swaps the `owner` and `member` roles in
 * `@repo/auth`, and records the audit, in one transaction.
 */
export type OwnershipTransferStore = {
  commit(input: {
    workspaceId: string;
    from: TeamMember;
    to: TeamMember;
    newRole: Role | null;
    /** The Role each membership's Employee moves to (ADR CM-0062 §4). */
    employeeRoles: readonly { memberId: string; roleId: string }[];
    by: string;
    now: Date;
    audits: readonly AuditEvent[];
  }): Promise<void>;
};

/** The Employee behind a sign-in membership (labour context, ADR CM-0062). */
export type MembershipEmployee = {
  id: string;
  roleId: string;
  isActive: boolean;
  projectIds: readonly string[];
};

/** Reads the live Employees of memberships, by membership id. */
export type MembershipEmployees = {
  ofMembers(
    workspaceId: string,
    memberIds: readonly string[],
  ): Promise<ReadonlyMap<string, MembershipEmployee>>;
};

/** Who the Owner may hand the Company to. */
export type OwnershipCandidate = {
  id: string;
  name: string;
  /** Their Role's name (ADR CM-0033); null when they have none. */
  role: string | null;
};

function byName(name: string) {
  const wanted = name.toLocaleLowerCase("en-IN");
  return (item: { name: string }) =>
    item.name.toLocaleLowerCase("en-IN") === wanted;
}

/**
 * "<name>'s access", as the Roles migration names a Role made for one
 * person (ADR CM-0030 §4), numbered when the name is taken.
 */
function accessRoleName(name: string, taken: ReadonlySet<string>): string {
  const base = `${name.slice(0, 80)}'s access`;
  if (!taken.has(base.toLowerCase())) return base;
  for (let index = 2; ; index += 1) {
    const candidate = `${base} ${String(index)}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * Transfer ownership (CM-907, ADR CM-0021 §10, CM-0062 §4): the Owner
 * hands the Company to an Employee who signs in, is active and has joined
 * (a Normal member), after entering a code sent to them. There is one
 * Owner at a time (ADR CM-0002). Routes have checked the caller is the
 * Owner.
 */
export class OwnershipHandlers {
  constructor(
    private readonly members: TeamMemberRepository,
    private readonly roles: RoleRepository,
    private readonly store: OwnershipTransferStore,
    private readonly codes: ActionCodeCheck,
    private readonly employees: MembershipEmployees,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /**
   * Active, joined Normal members other than the Owner whose Employee is
   * active, by name.
   */
  async candidates(workspaceId: string): Promise<OwnershipCandidate[]> {
    const [page, roles] = await Promise.all([
      this.members.list({
        workspaceId,
        limit: 1000,
        status: "active",
        memberType: "normal",
      }),
      this.roles.listAll(workspaceId),
    ]);
    const joined = page.items.filter(
      (member) => !member.isOwner && member.userId != null,
    );
    const employees = await this.employees.ofMembers(
      workspaceId,
      joined.map((member) => member.id),
    );
    const names = new Map(roles.map((role) => [role.id, role.name]));
    return joined
      .filter((member) => employees.get(member.id)?.isActive === true)
      .map((member) => ({
        id: member.id,
        name: member.details.name,
        role:
          member.roleIds.flatMap((id) => names.get(id) ?? []).join(", ") ||
          null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en-IN"));
  }

  /**
   * Makes the Team Member `memberId` the Owner. The new Owner gets every
   * right and no Role; the old Owner becomes a member on the Admin Role —
   * or, when the Company has deleted that Role, a Role made for them with
   * every right (ADR CM-0030). In the same transaction the new Owner's
   * Employee takes the Owner Role and the old Owner's Employee the Role
   * their membership gets; the old Owner's membership takes their
   * Employee's Projects (ADR CM-0062 §4). Refusals: 404
   * `TEAM_MEMBER_NOT_FOUND`, 409 `NEW_OWNER_NOT_ACTIVE` (their Employee is
   * Inactive too) / `NEW_OWNER_NO_EMPLOYEE` / `OWNER_IS_NORMAL` /
   * `ALREADY_OWNER`, and the code's own refusals.
   */
  async transfer(input: {
    workspaceId: string;
    by: string;
    sessionId: string;
    memberId: string;
    code: string;
  }): Promise<{ ownerId: string }> {
    const now = this.clock();
    const from = await this.members.findByUser(input.workspaceId, input.by);
    if (!from?.isOwner)
      throw forbidden("FORBIDDEN", "Only the Owner can do this.");
    const to = await this.members.findById(input.workspaceId, input.memberId);
    if (to == null)
      throw notFound(
        "TEAM_MEMBER_NOT_FOUND",
        "This Team Member was not found.",
      );
    if (to.id === from.id)
      throw conflict("ALREADY_OWNER", "You are already the Owner.");
    const employees = await this.employees.ofMembers(input.workspaceId, [
      from.id,
      to.id,
    ]);
    const toEmployee = employees.get(to.id);
    if (toEmployee == null)
      throw conflict(
        "NEW_OWNER_NO_EMPLOYEE",
        "Choose an Employee who signs in. This sign-in has no Employee.",
      );
    if (!toEmployee.isActive)
      throw conflict(
        "NEW_OWNER_NOT_ACTIVE",
        "Choose an active Employee who has joined the Company.",
      );
    const roles = await this.roles.listAll(input.workspaceId);
    const ownerRole = roles.find((role) => role.isOwner);
    if (ownerRole == null)
      throw new Error("Every Company has an Owner Role (ADR CM-0062 §3).");
    const adminRole = roles.find(byName(ADMIN_ROLE)) ?? null;
    const fromRole =
      adminRole ??
      Role.create({
        id: newId(now.getTime()),
        workspaceId: input.workspaceId,
        name: accessRoleName(
          from.details.name,
          new Set(roles.map((role) => role.name.toLowerCase())),
        ),
        permissions: PermissionSet.everything(),
        by: input.by,
        now,
      });
    const before = {
      from: { isOwner: true },
      to: {
        isOwner: false,
        roleId: to.roleId,
        additionalRoleIds: to.additionalRoleIds,
      },
    };
    to.becomeOwner(input.by, now);
    from.stepDownAsOwner(fromRole.id, input.by, now);
    // No longer on every Project: on their Employee's (ADR CM-0055 §4).
    const fromEmployee = employees.get(from.id);
    if (fromEmployee != null)
      from.assignToProjects(fromEmployee.projectIds, input.by, now);
    await this.codes({
      userId: input.by,
      purpose: "transfer_ownership",
      code: input.code,
      workspaceId: input.workspaceId,
      sessionId: input.sessionId,
    });
    await this.store.commit({
      workspaceId: input.workspaceId,
      from,
      to,
      newRole: fromRole === adminRole ? null : fromRole,
      employeeRoles: [
        { memberId: to.id, roleId: ownerRole.id },
        { memberId: from.id, roleId: fromRole.id },
      ],
      by: input.by,
      now,
      audits: [
        {
          workspaceId: input.workspaceId,
          actorUserId: input.by,
          action: "company.ownership_transferred",
          entityType: "team_member",
          entityId: to.id,
          before,
          after: {
            from: {
              memberId: from.id,
              userId: from.userId,
              isOwner: false,
              roleId: from.roleId,
            },
            to: {
              memberId: to.id,
              userId: to.userId,
              isOwner: true,
            },
          },
          occurredAt: now,
        },
      ],
    });
    return { ownerId: to.id };
  }
}
