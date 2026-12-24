import {
  PermissionSet,
  additionalOf,
  type MemberAccess,
} from "@/src/shared-kernel/access";
import type { AuditEvent } from "@/src/shared-kernel/audit";
import {
  DomainError,
  conflict,
  notFound,
} from "@/src/shared-kernel/domain-error";
import type { EventDispatcher } from "@/src/shared-kernel/events";
import { newId } from "@/src/shared-kernel/ids";

import type { Role } from "../domain/role";
import type { RoleRepository } from "../domain/role-repository";
import {
  keepLeftOut,
  staffSalary,
  type StaffSalaryInput,
} from "../domain/staff-salary";
import {
  TeamMember,
  teamMemberDetails,
  type MemberType,
} from "../domain/team-member";
import type {
  TeamMemberListParams,
  TeamMemberRepository,
} from "../domain/team-member-repository";
import type { CompanyMemberships } from "./company-memberships";
import { assertCanGrant, assertNotOwnRole } from "./grant-rules";
import type { PlanGate } from "./plan-gate";
import type { SignInAccounts } from "./sign-in-accounts";
import {
  toTeamMemberReadModel,
  type TeamMemberLookups,
  type TeamMemberReadModel,
} from "./team-member-read-model";

export type TeamMemberDetailsInput = {
  name: string;
  mobile?: string | null;
  email?: string | null;
  address?: string | null;
  aadhaar?: string | null;
  pan?: string | null;
  emergencyContact?: string | null;
};

/** A first password is 8–128 characters, as Better Auth's own rule. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/**
 * Why a password the admin typed was not used: someone already signs in
 * with that mobile (or email, without a mobile), so they get a Join Request
 * instead (ADR CM-0030 §3, CM-0077).
 */
export type PasswordIgnored = "existing_account" | null;

/** What became of a password the admin typed. */
export type PasswordOutcome = {
  passwordIgnored: PasswordIgnored;
  /**
   * The password was set, but someone else signs in with their email, so
   * they sign in with their mobile alone (ADR CM-0077).
   */
  emailTaken: boolean;
};

const PASSWORD_AS_TYPED: PasswordOutcome = {
  passwordIgnored: null,
  emailTaken: false,
};

export type TeamMemberWithPassword = TeamMemberReadModel & PasswordOutcome;

function assertPassword(password: string): void {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)
    throw new DomainError(
      "PASSWORD_INVALID",
      `The password must be ${String(PASSWORD_MIN)} to ${String(PASSWORD_MAX)} characters.`,
    );
}

/**
 * 400 `OWNER_ROLE` on the Role field: the Owner Role is held only by the
 * Owner's Employee and moves only by ownership transfer (ADR CM-0062 §3).
 */
export function ownerRoleRefused(): DomainError {
  return new DomainError(
    "OWNER_ROLE",
    "The Owner Role is only for the Owner. Choose another Role.",
    { details: { field: "roleId" } },
  );
}

/** 400 `MEMBER_EMAIL_REQUIRED` on the Email field: nothing can carry an invitation. */
export function memberEmailRequired(): DomainError {
  return new DomainError(
    "MEMBER_EMAIL_REQUIRED",
    "Enter an email to invite them, or set a password for them.",
    { details: { field: "email" } },
  );
}

/** Raised when a Team Member is added or invited again; CM-109 notifies them. */
export type TeamMemberInvited = {
  type: "TeamMemberInvited";
  workspaceId: string;
  memberId: string;
  occurredAt: Date;
};

/**
 * Sign-in memberships (CM-108): every one belongs to an Employee, which
 * makes, changes and removes it through the sign-in composition
 * (`src/composition/employee-sign-ins`, ADR CM-0062). Access is checked by
 * the Employee routes first.
 */
export class TeamMemberHandlers {
  constructor(
    private readonly members: TeamMemberRepository,
    private readonly roles: RoleRepository,
    private readonly plan: PlanGate,
    private readonly events: EventDispatcher,
    private readonly clock: () => Date = () => new Date(),
    /** Whether a mobile is a way to sign in by code (SMS on, ADR CM-0009). */
    private readonly mobileSignIn: () => boolean = () => true,
    /** Without them, setting a password is refused (unit tests). */
    private readonly accounts?: SignInAccounts,
    private readonly memberships?: CompanyMemberships,
  ) {}

  private async load(workspaceId: string, id: string): Promise<TeamMember> {
    const member = await this.members.findById(workspaceId, id);
    if (member == null)
      throw notFound(
        "TEAM_MEMBER_NOT_FOUND",
        "This Team Member was not found.",
      );
    return member;
  }

  /** A live Role a member may be given: never the Owner Role (400 `OWNER_ROLE`). */
  private async role(workspaceId: string, id: string): Promise<Role> {
    const role = await this.roles.findById(workspaceId, id);
    if (role == null)
      throw new DomainError("ROLE_NOT_FOUND", "Choose a Role from the list.");
    if (role.isOwner) throw ownerRoleRefused();
    return role;
  }

  /** What these Roles grant together (ADR CM-0070); each must be givable. */
  private async cellsOf(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<PermissionSet> {
    const roles = await Promise.all(
      ids.map((id) => this.role(workspaceId, id)),
    );
    return PermissionSet.union(roles.map((role) => role.access));
  }

  private async lookups(
    workspaceId: string,
    members: readonly TeamMember[],
  ): Promise<TeamMemberLookups> {
    const userIds = members.flatMap((member) =>
      member.userId == null || member.isOwner ? [] : [member.userId],
    );
    const emails = members.flatMap((member) =>
      member.userId == null || member.details.email == null
        ? []
        : [member.details.email],
    );
    const [roles, usersInOtherCompanies, usersByEmail] = await Promise.all([
      this.roles.listAll(workspaceId),
      userIds.length === 0 || this.accounts == null
        ? new Set<string>()
        : this.accounts.inOtherCompanies(workspaceId, userIds),
      this.accounts?.usersByEmail(emails) ?? new Map<string, string>(),
    ]);
    return {
      roles: new Map(roles.map((role) => [role.id, role])),
      usersInOtherCompanies,
      usersByEmail,
    };
  }

  private async view(member: TeamMember): Promise<TeamMemberReadModel> {
    return toTeamMemberReadModel(
      member,
      await this.lookups(member.workspaceId, [member]),
    );
  }

  private audit(
    member: TeamMember,
    by: string,
    action: string,
    before?: unknown,
  ): AuditEvent {
    return {
      workspaceId: member.workspaceId,
      actorUserId: by,
      action,
      entityType: "team_member",
      entityId: member.id,
      before,
      after: {
        name: member.details.name,
        memberType: member.memberType,
        status: member.status,
        projectIds: member.projectIds,
        roleId: member.roleId,
        additionalRoleIds: member.additionalRoleIds,
        salary: member.salary,
      },
    };
  }

  private async invited(member: TeamMember): Promise<void> {
    const event: TeamMemberInvited = {
      type: "TeamMemberInvited",
      workspaceId: member.workspaceId,
      memberId: member.id,
      occurredAt: this.clock(),
    };
    await this.events.dispatch([event]);
  }

  async list(params: TeamMemberListParams): Promise<{
    items: TeamMemberReadModel[];
    total: number;
    hasMore: boolean;
  }> {
    const page = await this.members.list(params);
    const lookups = await this.lookups(params.workspaceId, page.items);
    return {
      items: page.items.map((member) => toTeamMemberReadModel(member, lookups)),
      total: page.total,
      hasMore: page.hasMore,
    };
  }

  async get(workspaceId: string, id: string): Promise<TeamMemberReadModel> {
    return this.view(await this.load(workspaceId, id));
  }

  /** The live members among `ids`, in one read. */
  async getMany(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<TeamMemberReadModel[]> {
    const members = await this.members.findByIds(workspaceId, ids);
    const lookups = await this.lookups(workspaceId, members);
    return members.map((member) => toTeamMemberReadModel(member, lookups));
  }

  /**
   * Whether an invitation can reach them: an email, or a mobile while SMS
   * is on (ADR CM-0009).
   */
  private reachable(member: TeamMember): boolean {
    return (
      member.details.email != null ||
      (member.details.mobile != null && this.mobileSignIn())
    );
  }

  /**
   * A new sign-in (ADR CM-0030 §6, CM-0062 §2). Joining Pending with an
   * invite link; then one of three outcomes:
   *
   * - `password`: the sign-in account is made and the member is Active at
   *   once, to change it at first sign-in — unless someone else signs in
   *   with that mobile: the password is ignored (`passwordIgnored:
   *   "existing_account"`) and they get an ordinary Join Request, invited
   *   when there is an email.
   * - `invite` true: the invitation goes out; 400 `MEMBER_EMAIL_REQUIRED`
   *   when nothing can carry it (an email, or a mobile while SMS is on).
   * - `invite` false: a record only, to invite later.
   *
   * Omitting `invite` invites when an invitation can reach them (seeds,
   * tests). The grantor must hold every cell of every Role given (403
   * `CANNOT_GRANT`); without a Role the member can do nothing.
   */
  async invite(input: {
    workspaceId: string;
    by: string;
    /** Who is giving the Role; the Owner when omitted (tests, seeds). */
    grantor?: MemberAccess;
    details: TeamMemberDetailsInput;
    /**
     * The salary set-up (ADR CM-0033 §3); none when left out. The route
     * drops the type and amounts without Financial (ADR CM-0032 §3).
     */
    salary?: StaffSalaryInput;
    memberType: MemberType;
    projectIds?: readonly string[];
    roleId?: string | null;
    /** Roles besides `roleId` (ADR CM-0070); ignored without it. */
    additionalRoleIds?: readonly string[];
    invite?: boolean;
    password?: string | null;
  }): Promise<TeamMemberWithPassword> {
    const now = this.clock();
    const details = teamMemberDetails(input.details);
    const salary = staffSalary(input.salary ?? {});
    const roleId = input.roleId ?? null;
    const additionalRoleIds =
      roleId == null ? [] : additionalOf(roleId, input.additionalRoleIds ?? []);
    const cells = await this.cellsOf(
      input.workspaceId,
      roleId == null ? [] : [roleId, ...additionalRoleIds],
    );
    const password = input.password ?? null;
    if (password != null) {
      assertPassword(password);
      this.passwordAccounts();
    }
    await this.plan.assertCanAdd(
      input.workspaceId,
      input.memberType === "hrms" ? "hrms_member" : "team_member",
    );
    if (input.grantor != null) assertCanGrant(input.grantor, cells);
    const member = TeamMember.invite({
      id: newId(now.getTime()),
      workspaceId: input.workspaceId,
      details,
      salary,
      memberType: input.memberType,
      projectIds: input.memberType === "hrms" ? [] : (input.projectIds ?? []),
      roleId,
      additionalRoleIds,
      by: input.by,
      now,
    });
    if (password == null && input.invite === true && !this.reachable(member))
      throw memberEmailRequired();
    await this.members.save(
      member,
      this.audit(member, input.by, "team_member.invited"),
    );
    if (password != null) return this.giveAccount(member, password, input.by);
    if (input.invite ?? this.reachable(member)) await this.invited(member);
    return { ...(await this.view(member)), ...PASSWORD_AS_TYPED };
  }

  private passwordAccounts(): {
    accounts: SignInAccounts;
    memberships: CompanyMemberships;
  } {
    if (this.accounts == null || this.memberships == null)
      throw new Error("Setting a password needs the sign-in accounts.");
    return { accounts: this.accounts, memberships: this.memberships };
  }

  /**
   * A member without a User gets one with `password` (ADR CM-0030 §3, §6):
   * made with their mobile and email, either of which signs them in (ADR
   * CM-0062 §2), added to the Company and linked, so they are Active. When
   * a User already has their mobile or email (ADR CM-0077):
   *
   * - one this Company made and removed, whose password nobody replaced and
   *   who is in no Company, is theirs again with the new password;
   * - one with only their email is left alone: they sign in with their
   *   mobile (`emailTaken`);
   * - for any other the password is ignored and the member stays (or is
   *   again) a Join Request, invited when there is an email.
   */
  private async giveAccount(
    member: TeamMember,
    password: string,
    by: string,
  ): Promise<TeamMemberWithPassword> {
    const { accounts, memberships } = this.passwordAccounts();
    const { details } = member;
    const account = await accounts.createPasswordAccount(
      {
        name: details.name,
        email: details.email,
        phoneNumber: details.mobile,
        password,
      },
      (userId) => this.members.removedUser(member.workspaceId, userId),
    );
    if (!account.created) {
      if (member.status !== "joining_pending") {
        member.resendInvite(by, this.clock());
        await this.members.save(
          member,
          this.audit(member, by, "team_member.invite_resent"),
        );
      }
      if (details.email != null) await this.invited(member);
      return {
        ...(await this.view(member)),
        passwordIgnored: "existing_account",
        emailTaken: false,
      };
    }
    await memberships.addMember({
      workspaceId: member.workspaceId,
      userId: account.userId,
    });
    member.linkAccount(account.userId, by, this.clock());
    try {
      await this.members.save(
        member,
        this.audit(
          member,
          by,
          account.reused
            ? "team_member.account_reused"
            : "team_member.account_created",
        ),
      );
    } catch (error) {
      await memberships.removeMember({
        workspaceId: member.workspaceId,
        userId: account.userId,
      });
      throw error;
    }
    return {
      ...(await this.view(member)),
      passwordIgnored: null,
      emailTaken: account.emailTaken,
    };
  }

  /**
   * Edit details, salary and Member Type; the Role stays (ADR CM-0030).
   * Each salary field left out keeps the stored one (a member without
   * Financial never sees the amounts); a null amount clears it (ADR
   * CM-0032 §3, CM-0033 §3).
   */
  async update(input: {
    workspaceId: string;
    id: string;
    by: string;
    details: TeamMemberDetailsInput;
    salary?: StaffSalaryInput;
    memberType: MemberType;
  }): Promise<TeamMemberReadModel> {
    const now = this.clock();
    const member = await this.load(input.workspaceId, input.id);
    const before = this.audit(member, input.by, "").after;
    // Screens only ever hold masked identifiers: leaving Aadhaar or PAN out
    // keeps what is stored; null clears it.
    const details = teamMemberDetails({
      ...input.details,
      aadhaar:
        input.details.aadhaar === undefined
          ? member.details.aadhaar
          : input.details.aadhaar,
      pan:
        input.details.pan === undefined
          ? member.details.pan
          : input.details.pan,
    });
    // A mobile signs them in whatever the SMS switch (ADR CM-0053, CM-0062
    // §2): a new one moves their sign-in with it. A mobile cleared leaves
    // the account as it is; they still sign in with their email.
    const moveSignIn =
      member.userId != null &&
      details.mobile != null &&
      details.mobile !== member.details.mobile;
    member.updateDetails(details, input.by, now, { mobileIsSignIn: false });
    if (moveSignIn && details.mobile != null)
      await this.moveSignInMobile(input.workspaceId, member, details.mobile);
    if (input.salary !== undefined)
      member.setSalary(
        staffSalary(keepLeftOut(input.salary, member.salary)),
        input.by,
        now,
      );
    if (input.memberType !== member.memberType) {
      if (input.memberType === "hrms")
        await this.plan.assertCanAdd(input.workspaceId, "hrms_member");
      else await this.plan.assertCanAdd(input.workspaceId, "team_member");
      member.changeType(input.memberType, input.by, now);
    }
    await this.members.save(
      member,
      this.audit(member, input.by, "team_member.updated", before),
    );
    return this.view(member);
  }

  /**
   * Points a member's sign-in at their new mobile (ADR CM-0053). 409
   * `MOBILE_LOCKED` when their User also works with another Company; 409
   * `MOBILE_IN_USE` when someone else signs in with it.
   */
  private async moveSignInMobile(
    workspaceId: string,
    member: TeamMember,
    mobile: string,
  ): Promise<void> {
    const userId = member.userId;
    if (userId == null) return;
    const { accounts } = this.passwordAccounts();
    const others = await accounts.inOtherCompanies(workspaceId, [userId]);
    if (others.has(userId))
      throw new DomainError(
        "MOBILE_LOCKED",
        "They also work with another Company and sign in with this mobile, so only they can change it.",
        { kind: "conflict" },
      );
    if ((await accounts.changeSignInMobile(userId, mobile)) === "in_use")
      throw conflict(
        "MOBILE_IN_USE",
        "Someone else already signs in with this mobile number.",
      );
  }

  /**
   * Replaces the member's Roles (ADR CM-0030, CM-0070): the main one and any
   * besides it. 409 `OWNER_HAS_NO_ROLE` for the Owner; 400 `OWNER_ROLE` for
   * the Owner Role; 403 `OWN_ROLE` for the grantor's own record and
   * `CANNOT_GRANT` for a cell the grantor lacks of a Role newly given. A
   * Role the member already holds is not given again, so keeping it, or
   * making it the main one, needs nothing.
   */
  async setRoles(input: {
    workspaceId: string;
    id: string;
    by: string;
    grantor?: MemberAccess;
    roleId: string;
    additionalRoleIds?: readonly string[];
  }): Promise<TeamMemberReadModel> {
    const member = await this.load(input.workspaceId, input.id);
    const additional = additionalOf(
      input.roleId,
      input.additionalRoleIds ?? [],
    );
    const given = await this.cellsOf(
      input.workspaceId,
      [input.roleId, ...additional].filter(
        (id) => !member.roleIds.includes(id),
      ),
    );
    if (input.grantor != null && !member.isOwner) {
      assertNotOwnRole(input.grantor, { userId: member.userId });
      assertCanGrant(input.grantor, given);
    }
    const before = {
      roleId: member.roleId,
      additionalRoleIds: member.additionalRoleIds,
    };
    member.setRoles(input.roleId, additional, input.by, this.clock());
    await this.members.save(
      member,
      this.audit(member, input.by, "team_member.role_changed", before),
    );
    return this.view(member);
  }

  /**
   * Set a new password (ADR CM-0030 §7). Without a User yet, as Add User
   * with a password. With one: only when that User belongs to no other
   * Company (409 `USER_IN_OTHER_COMPANY`), never the Owner's (409
   * `OWNER_PASSWORD`); they must change it at their next sign-in and every
   * session of theirs ends. With a mobile, their sign-in then uses it too
   * (ADR CM-0053), and alone when someone else has their email
   * (`emailTaken`, ADR CM-0077).
   */
  async setPassword(input: {
    workspaceId: string;
    id: string;
    by: string;
    /** Who is setting it; the Owner when omitted (tests, seeds). */
    grantor?: MemberAccess;
    password: string;
  }): Promise<TeamMemberWithPassword> {
    const member = await this.load(input.workspaceId, input.id);
    if (member.isOwner)
      throw conflict("OWNER_PASSWORD", "The Owner changes their own password.");
    if (input.grantor != null) {
      // Whoever sets a password can sign in as that person, so they must
      // already hold everything that person can do, and it is never their
      // own (they use Change password).
      assertNotOwnRole(input.grantor, { userId: member.userId });
      const held = await Promise.all(
        member.roleIds.map((id) => this.roles.findById(input.workspaceId, id)),
      );
      assertCanGrant(
        input.grantor,
        PermissionSet.union(held.flatMap((role) => role?.access ?? [])),
      );
    }
    assertPassword(input.password);
    const { accounts } = this.passwordAccounts();
    if (member.userId == null)
      return this.giveAccount(member, input.password, input.by);
    const others = await accounts.inOtherCompanies(input.workspaceId, [
      member.userId,
    ]);
    if (others.has(member.userId))
      throw conflict(
        "USER_IN_OTHER_COMPANY",
        "This User also works with another Company, so only they can change their password.",
      );
    // A sign-in made by email may have no sign-in mobile yet: the password
    // they get works with their mobile too (ADR CM-0053).
    if (member.details.mobile != null)
      await this.moveSignInMobile(
        input.workspaceId,
        member,
        member.details.mobile,
      );
    await accounts.setTemporaryPassword(member.userId, input.password);
    await this.members.save(member, {
      workspaceId: member.workspaceId,
      actorUserId: input.by,
      action: "team_member.password_set",
      entityType: "team_member",
      entityId: member.id,
    });
    const view = await this.view(member);
    return {
      ...view,
      passwordIgnored: null,
      emailTaken: view.emailInUse && view.mobile != null,
    };
  }

  async assignProjects(input: {
    workspaceId: string;
    id: string;
    by: string;
    projectIds: readonly string[];
  }): Promise<TeamMemberReadModel> {
    const member = await this.load(input.workspaceId, input.id);
    const before = { projectIds: member.projectIds };
    member.assignToProjects(input.projectIds, input.by, this.clock());
    await this.members.save(
      member,
      this.audit(member, input.by, "team_member.projects_changed", before),
    );
    return this.view(member);
  }

  /**
   * A fresh invite link, sent again. While SMS is off the invitation goes
   * only by email, so a member without one cannot be invited (ADR CM-0009).
   */
  async resendInvite(input: {
    workspaceId: string;
    id: string;
    by: string;
  }): Promise<TeamMemberReadModel> {
    const member = await this.load(input.workspaceId, input.id);
    if (
      member.status !== "active" &&
      member.details.email == null &&
      !this.mobileSignIn()
    )
      throw conflict(
        "MEMBER_EMAIL_REQUIRED",
        "Add an email to invite this Team Member.",
      );
    member.resendInvite(input.by, this.clock());
    await this.members.save(
      member,
      this.audit(member, input.by, "team_member.invite_resent"),
    );
    await this.invited(member);
    return this.view(member);
  }

  /** Tombstones the record; the caller removes the membership (CM-110). */
  async remove(input: {
    workspaceId: string;
    id: string;
    by: string;
  }): Promise<{ userId: string | null }> {
    const member = await this.load(input.workspaceId, input.id);
    member.remove(input.by, this.clock());
    await this.members.save(
      member,
      this.audit(member, input.by, "team_member.removed"),
    );
    return { userId: member.userId };
  }
}
