import { prisma, type PrismaClient } from "@repo/construction-db";

import {
  ownerEmployeeRefused,
  type CreateEmployeeInput,
  type EmployeeHandlers,
  type UpdateEmployeeInput,
} from "@/src/labour/application/employee-handlers";
import type { EmployeeReadModel } from "@/src/labour/application/employee-ports";
import type { Employee } from "@/src/labour/domain/employee";
import { createEmployeeHandlers } from "@/src/labour/infrastructure/create-employee-handlers";
import type { CompanyMemberships } from "@/src/organization/application/company-memberships";
import type {
  PasswordOutcome,
  TeamMemberHandlers,
  TeamMemberWithPassword,
} from "@/src/organization/application/team-member-handlers";
import type { TeamMemberReadModel } from "@/src/organization/application/team-member-read-model";
import type {
  MemberType,
  TeamMemberStatus,
} from "@/src/organization/domain/team-member";
import { authCompanyMemberships } from "@/src/organization/infrastructure/auth-company-memberships";
import { createTeamMemberHandlers } from "@/src/organization/infrastructure/create-team-member-handlers";
import type { MemberAccess } from "@/src/shared-kernel/access";
import { DomainError, conflict } from "@/src/shared-kernel/domain-error";

/**
 * An Employee's sign-in (ADR CM-0055 §4, CM-0062 §2): a membership on
 * their Role. They sign in with their mobile or their email, with the
 * password set for them or by accepting an invitation.
 */
export type EmployeeSignIn = {
  memberId: string;
  status: TeamMemberStatus;
  /** Set password may be used (ADR CM-0030 §7). */
  canSetPassword: boolean;
  /** Their User also works with another Company: the mobile stays. */
  mobileLocked: boolean;
  /** Someone else signs in with their email (ADR CM-0077). */
  emailInUse: boolean;
  invitedAt: Date | null;
  joinedAt: Date | null;
  memberType: MemberType;
  /** `/join/<token>` while Joining Pending (ADR CM-0062 §2). */
  invitePath: string | null;
};

export type EmployeeWithSignIn = EmployeeReadModel & {
  /** Null when they do not sign in. */
  signIn: EmployeeSignIn | null;
};

/**
 * "Can sign in" and, to turn it on, a first password or an invitation.
 * Left out on Edit keeps the sign-in as it is; the method and password are
 * only read when a sign-in is made (Set password changes it later).
 */
export type EmployeeSignInInput = {
  canSignIn: boolean;
  /** How a new sign-in starts; `password` when left out (ADR CM-0062 §2). */
  method?: SignInMethod;
  password?: string | null;
  /** Normal on a new sign-in when left out; kept on Edit when left out. */
  memberType?: MemberType;
};

/** Set a first password, or send an invitation (ADR CM-0062 §2). */
export const SIGN_IN_METHODS = ["password", "invite"] as const;
export type SignInMethod = (typeof SIGN_IN_METHODS)[number];

/** An Employee whose sign-in may just have been given a password. */
export type EmployeeWithPassword = EmployeeWithSignIn & PasswordOutcome;

export type EmployeeCreated = EmployeeWithPassword & {
  passwordSet: boolean;
};

function passwordOutcome(
  member: TeamMemberWithPassword | null,
): PasswordOutcome {
  return {
    passwordIgnored: member?.passwordIgnored ?? null,
    emailTaken: member?.emailTaken ?? false,
  };
}

/** 400 `PASSWORD_REQUIRED` on the Password field. */
function passwordRequired(): DomainError {
  return new DomainError(
    "PASSWORD_REQUIRED",
    "Set a first password for them, or invite them instead.",
    { details: { field: "password" } },
  );
}

/**
 * 400 `MEMBER_CONTACT_REQUIRED` on the Mobile field: they sign in with
 * their mobile or their email (ADR CM-0062 §2).
 */
function memberContactRequired(): DomainError {
  return new DomainError(
    "MEMBER_CONTACT_REQUIRED",
    "An Employee who can sign in needs a mobile number or an email: enter one.",
    { details: { field: "mobile" } },
  );
}

/** 409 `EMPLOYEE_NOT_INVITED`: Resend invite needs a Joining Pending sign-in. */
function notInvited(): DomainError {
  return conflict(
    "EMPLOYEE_NOT_INVITED",
    "This Employee has no invitation waiting. Turn on Can sign in and invite them first.",
  );
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((id) => right.has(id));
}

function signInOf(member: TeamMemberReadModel): EmployeeSignIn {
  return {
    memberId: member.id,
    status: member.status,
    canSetPassword: member.canSetPassword,
    mobileLocked: member.userId != null && member.inOtherCompany,
    emailInUse: member.emailInUse,
    invitedAt: member.invitedAt,
    joinedAt: member.joinedAt,
    memberType: member.memberType,
    invitePath: member.invitePath,
  };
}

/** What a command made, kept outside the hook so a failure can undo it. */
type Made = {
  member: TeamMemberWithPassword | null;
  /** Their sign-in was given the edit's Roles. */
  rolesGiven?: boolean;
};

/**
 * Employees and their optional sign-in (ADR CM-0055 §4, CM-0062): the only
 * way a sign-in is made, changed or removed. The labour context holds the
 * Employee; the organization context the membership, which follows the
 * Employee: their Roles, name, mobile and email, and their Projects
 * (`employee_projects`), so they see what they work on. Turning "Can sign
 * in" off, or deleting the Employee, removes it.
 *
 * The two contexts write in their own transactions. The membership is made
 * or changed after every check of the Employee has passed and before the
 * Employee is written; a failed Employee write removes a membership it had
 * just made. Routes check the Employees menu (`masters.labours`) first;
 * making a sign-in or changing its Role also needs every cell of the Role
 * (403 `CANNOT_GRANT`).
 *
 * The Owner's Employee (on the Owner Role, ADR CM-0062 §4) is edited only
 * by the Owner, and nobody turns its sign-in off, changes its Role, sets
 * its password or deletes it (403 `OWNER_EMPLOYEE`). Its membership is the
 * Owner's, which keeps no Role.
 */
export class EmployeeSignInHandlers {
  constructor(
    readonly employees: EmployeeHandlers,
    private readonly members: TeamMemberHandlers,
    private readonly memberships: CompanyMemberships,
  ) {}

  private async member(
    workspaceId: string,
    id: string | null,
  ): Promise<TeamMemberReadModel | null> {
    if (id == null) return null;
    try {
      return await this.members.get(workspaceId, id);
    } catch (error) {
      if (error instanceof DomainError && error.kind === "not_found")
        return null;
      throw error;
    }
  }

  /** The Employee with how they sign in. */
  async withSignIn(
    workspaceId: string,
    item: EmployeeReadModel,
  ): Promise<EmployeeWithSignIn> {
    const member = await this.member(workspaceId, item.teamMemberId);
    return { ...item, signIn: member == null ? null : signInOf(member) };
  }

  /** Many Employees with how each signs in, in one read of the members. */
  async withSignIns(
    workspaceId: string,
    items: readonly EmployeeReadModel[],
  ): Promise<EmployeeWithSignIn[]> {
    const ids = new Set(
      items.flatMap((item) =>
        item.teamMemberId == null ? [] : [item.teamMemberId],
      ),
    );
    if (ids.size === 0) return items.map((item) => ({ ...item, signIn: null }));
    const members = await this.members.getMany(workspaceId, [...ids]);
    const byId = new Map(
      members.map((member) => [member.id, signInOf(member)]),
    );
    return items.map((item) => ({
      ...item,
      signIn:
        item.teamMemberId == null
          ? null
          : (byId.get(item.teamMemberId) ?? null),
    }));
  }

  async get(workspaceId: string, id: string): Promise<EmployeeWithSignIn> {
    return this.withSignIn(
      workspaceId,
      await this.employees.get(workspaceId, id),
    );
  }

  /**
   * A new membership on the Employee's Role and Projects (an HRMS one is on
   * none), with a first password or an invitation; recorded on the
   * Employee and in `made`. 400 `MEMBER_CONTACT_REQUIRED` with neither
   * mobile nor email, `PASSWORD_REQUIRED` with method `password` and no
   * password; `invite` refuses `MEMBER_EMAIL_REQUIRED` and checks the
   * plan's seats.
   */
  private async newSignIn(input: {
    workspaceId: string;
    by: string;
    grantor: MemberAccess;
    employee: Employee;
    signIn: EmployeeSignInInput;
    made: Made;
  }): Promise<void> {
    const { employee, signIn } = input;
    const { details } = employee;
    if (details.mobile == null && details.email == null)
      throw memberContactRequired();
    const inviting = signIn.method === "invite";
    const password = inviting ? null : (signIn.password ?? null);
    if (!inviting && password == null) throw passwordRequired();
    const memberType = signIn.memberType ?? "normal";
    input.made.member = await this.members.invite({
      workspaceId: input.workspaceId,
      by: input.by,
      grantor: input.grantor,
      details: {
        name: details.name,
        mobile: details.mobile,
        email: details.email,
      },
      memberType,
      projectIds: memberType === "hrms" ? [] : [...employee.projectIds],
      roleId: details.roleId,
      additionalRoleIds: details.additionalRoleIds,
      invite: inviting,
      password,
    });
    employee.setSignIn(input.made.member.id, input.by, employee.updatedAt);
  }

  /** Takes a sign-in back: the record is tombstoned, the membership ends. */
  private async removeSignIn(
    workspaceId: string,
    memberId: string,
    by: string,
  ): Promise<void> {
    let userId: string | null;
    try {
      ({ userId } = await this.members.remove({
        workspaceId,
        id: memberId,
        by,
      }));
    } catch (error) {
      if (error instanceof DomainError && error.kind === "not_found") return;
      throw error;
    }
    if (userId != null)
      await this.memberships.removeMember({ workspaceId, userId });
  }

  /**
   * Add Employee. With "Can sign in": 400 `MEMBER_CONTACT_REQUIRED` with
   * neither mobile nor email; `PASSWORD_REQUIRED` without a password when
   * setting one; `MEMBER_EMAIL_REQUIRED` when inviting and nothing can carry
   * the invitation. Someone who already signs in with that mobile gets a
   * Join Request instead (`passwordIgnored`, ADR CM-0077). 400 `OWNER_ROLE`
   * for the Owner Role.
   */
  async create(input: {
    workspaceId: string;
    by: string;
    grantor: MemberAccess;
    employee: CreateEmployeeInput;
    signIn?: EmployeeSignInInput;
  }): Promise<EmployeeCreated> {
    const { signIn } = input;
    const made: Made = { member: null };
    let created: EmployeeReadModel;
    try {
      created = await this.employees.create({
        workspaceId: input.workspaceId,
        employee: input.employee,
        by: input.by,
        beforeWrite:
          signIn?.canSignIn !== true
            ? undefined
            : (employee) =>
                this.newSignIn({ ...input, employee, signIn, made }),
      });
    } catch (error) {
      if (made.member != null)
        await this.removeSignIn(input.workspaceId, made.member.id, input.by);
      throw error;
    }
    const { member } = made;
    return {
      ...created,
      signIn: member == null ? null : signInOf(member),
      ...passwordOutcome(member),
      passwordSet:
        member != null &&
        member.passwordIgnored == null &&
        member.status === "active",
    };
  }

  /**
   * Edit Employee. "Can sign in" turned on makes a sign-in (as on Add);
   * left on, the sign-in takes the new Roles, name, mobile and email (a new
   * mobile moves it, 409 `MOBILE_IN_USE` / `MOBILE_LOCKED`, ADR CM-0053
   * §3), its Member Type when given (the plan's seats checked) and the
   * Employee's Projects; turned off, it is removed. 409 `EMPLOYEE_CHANGED`
   * when the Employee is stale; 403 `OWNER_EMPLOYEE` for the Owner's
   * Employee unless the Owner edits it, and for anyone turning its sign-in
   * off or changing its Role.
   */
  async update(input: {
    workspaceId: string;
    id: string;
    by: string;
    grantor: MemberAccess;
    employee: UpdateEmployeeInput;
    signIn?: EmployeeSignInInput;
  }): Promise<EmployeeWithPassword> {
    const current = await this.employees.get(input.workspaceId, input.id);
    const had =
      (await this.member(input.workspaceId, current.teamMemberId))?.id ?? null;
    const wants = input.signIn?.canSignIn ?? current.teamMemberId != null;
    const signIn = input.signIn ?? { canSignIn: wants };
    const made: Made = { member: null };
    let updated: EmployeeReadModel;
    try {
      updated = await this.employees.update({
        workspaceId: input.workspaceId,
        id: input.id,
        employee: input.employee,
        by: input.by,
        actor: input.grantor,
        beforeWrite: async (employee) => {
          if (!wants && current.isOwner)
            throw ownerEmployeeRefused("The Owner always signs in.");
          if (wants && had == null)
            await this.newSignIn({ ...input, employee, signIn, made });
          else if (wants && had != null)
            await this.follow(
              input,
              had,
              current.details,
              employee,
              signIn.memberType,
              made,
            );
          // Turned off, or a membership already gone: cleared.
          else if (employee.teamMemberId != null)
            employee.setSignIn(null, input.by, employee.updatedAt);
        },
      });
    } catch (error) {
      if (made.member != null)
        await this.removeSignIn(input.workspaceId, made.member.id, input.by);
      if (made.rolesGiven === true && had != null)
        await this.restoreRoles(input.workspaceId, input.id, had, input.by);
      throw error;
    }
    if (!wants && had != null)
      await this.removeSignIn(input.workspaceId, had, input.by);
    if (wants && had != null)
      await this.syncProjects(input.workspaceId, [updated], input.by);
    return {
      ...(await this.withSignIn(input.workspaceId, updated)),
      ...passwordOutcome(made.member),
    };
  }

  /**
   * The sign-in takes the Employee's Roles, name, mobile and email, and the
   * Member Type when given. The Owner's keeps no Role (ADR CM-0062 §3).
   */
  private async follow(
    input: { workspaceId: string; by: string; grantor: MemberAccess },
    memberId: string,
    before: Pick<EmployeeReadModel["details"], "roleId" | "additionalRoleIds">,
    employee: Employee,
    memberType: MemberType | undefined,
    made: Made,
  ): Promise<void> {
    const { details } = employee;
    if (details.mobile == null && details.email == null)
      throw memberContactRequired();
    const member = await this.members.get(input.workspaceId, memberId);
    const rolesChanged =
      details.roleId !== before.roleId ||
      !sameSet(details.additionalRoleIds, before.additionalRoleIds);
    if (rolesChanged && !member.isOwner) {
      await this.members.setRoles({
        workspaceId: input.workspaceId,
        id: memberId,
        by: input.by,
        grantor: input.grantor,
        roleId: details.roleId,
        additionalRoleIds: details.additionalRoleIds,
      });
      made.rolesGiven = true;
    }
    await this.members.update({
      workspaceId: input.workspaceId,
      id: memberId,
      by: input.by,
      details: {
        name: details.name,
        mobile: details.mobile,
        email: details.email,
      },
      memberType: memberType ?? member.memberType,
    });
  }

  /**
   * After an edit that failed once the sign-in had its Roles: the sign-in
   * goes back to the Roles the Employee is stored with, so it never allows
   * what the Employee's Roles do not.
   */
  private async restoreRoles(
    workspaceId: string,
    employeeId: string,
    memberId: string,
    by: string,
  ): Promise<void> {
    const { details } = await this.employees.get(workspaceId, employeeId);
    await this.members.setRoles({
      workspaceId,
      id: memberId,
      by,
      roleId: details.roleId,
      additionalRoleIds: details.additionalRoleIds,
    });
  }

  /**
   * Gives the sign-ins of these Employees their Projects (ADR CM-0055 §4),
   * after Edit, a transfer or a change on a Project's Teams. Each change
   * is audited `team_member.projects_changed`. HRMS members are on no
   * Project; the Owner is on every one, so neither changes.
   */
  async syncProjects(
    workspaceId: string,
    employees: readonly Pick<EmployeeReadModel, "teamMemberId" | "projects">[],
    by: string,
  ): Promise<void> {
    for (const employee of employees) {
      const member = await this.member(workspaceId, employee.teamMemberId);
      if (member == null || member.memberType === "hrms" || member.isOwner)
        continue;
      const projectIds = employee.projects.map((project) => project.id);
      if (sameSet(member.projectIds, projectIds)) continue;
      await this.members.assignProjects({
        workspaceId,
        id: member.id,
        by,
        projectIds,
      });
    }
  }

  /** The same, by Employee id, with their Projects as they are now. */
  async syncProjectsOf(
    workspaceId: string,
    employeeIds: readonly string[],
    by: string,
  ): Promise<void> {
    const employees = await Promise.all(
      [...new Set(employeeIds)].map((id) =>
        this.employees.get(workspaceId, id),
      ),
    );
    await this.syncProjects(workspaceId, employees, by);
  }

  /** Transfer (CM-206); the sign-ins then follow the new Projects. */
  async transfer(
    input: Parameters<EmployeeHandlers["transfer"]>[0],
  ): Promise<EmployeeWithSignIn[]> {
    const moved = await this.employees.transfer(input);
    await this.syncProjects(input.workspaceId, moved, input.by);
    return this.withSignIns(input.workspaceId, moved);
  }

  /**
   * Active or Inactive (403 `OWNER_EMPLOYEE` for the Owner's Employee: only
   * the Owner touches it, and nobody makes it Inactive). `leavingDate` is
   * their last day when made Inactive; today when left out (ADR CM-0075).
   */
  async setActive(input: {
    workspaceId: string;
    id: string;
    active: boolean;
    leavingDate?: string;
    by: string;
    actor: MemberAccess;
  }): Promise<EmployeeWithSignIn> {
    return this.withSignIn(
      input.workspaceId,
      await this.employees.setActive(input),
    );
  }

  /**
   * A new temporary password (ADR CM-0030 §7); 409 `EMPLOYEE_NO_SIGN_IN`
   * for an Employee who does not sign in; 403 `OWNER_EMPLOYEE` for the
   * Owner's Employee (the Owner changes their own, ADR CM-0062 §4).
   */
  async setPassword(input: {
    workspaceId: string;
    id: string;
    by: string;
    grantor: MemberAccess;
    password: string;
  }): Promise<EmployeeWithPassword> {
    const current = await this.get(input.workspaceId, input.id);
    if (current.isOwner)
      throw ownerEmployeeRefused(
        "The Owner changes their own password in My Profile.",
      );
    if (current.signIn == null)
      throw conflict(
        "EMPLOYEE_NO_SIGN_IN",
        "This Employee does not sign in. Turn on Can sign in on Edit first.",
      );
    const result = await this.members.setPassword({
      workspaceId: input.workspaceId,
      id: current.signIn.memberId,
      by: input.by,
      grantor: input.grantor,
      password: input.password,
    });
    return {
      ...(await this.get(input.workspaceId, input.id)),
      ...passwordOutcome(result),
    };
  }

  /**
   * Resend invite (ADR CM-0062 §2): a fresh invite link, sent again. 409
   * `EMPLOYEE_NOT_INVITED` unless their sign-in is Joining Pending; 409
   * `MEMBER_EMAIL_REQUIRED` when nothing can carry it (SMS off, no email).
   */
  async resendInvite(input: {
    workspaceId: string;
    id: string;
    by: string;
  }): Promise<EmployeeWithSignIn> {
    const current = await this.get(input.workspaceId, input.id);
    if (current.signIn?.status !== "joining_pending") throw notInvited();
    await this.members.resendInvite({
      workspaceId: input.workspaceId,
      id: current.signIn.memberId,
      by: input.by,
    });
    return this.get(input.workspaceId, input.id);
  }

  /**
   * Deletes the Employee (409 `EMPLOYEE_HAS_RECORDS` while they have
   * attendance or payments; 403 `OWNER_EMPLOYEE` for the Owner's) and then
   * takes back their sign-in.
   */
  async delete(input: {
    workspaceId: string;
    id: string;
    by: string;
  }): Promise<void> {
    const { teamMemberId } = await this.employees.delete(input);
    if (teamMemberId != null)
      await this.removeSignIn(input.workspaceId, teamMemberId, input.by);
  }
}

export function createEmployeeSignInHandlers(deps?: {
  prisma?: PrismaClient;
  employees?: EmployeeHandlers;
  members?: TeamMemberHandlers;
  memberships?: CompanyMemberships;
}): EmployeeSignInHandlers {
  const db = deps?.prisma ?? prisma;
  return new EmployeeSignInHandlers(
    deps?.employees ?? createEmployeeHandlers({ prisma: db }).employees,
    deps?.members ?? createTeamMemberHandlers({ prisma: db }),
    deps?.memberships ?? authCompanyMemberships,
  );
}
