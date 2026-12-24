import {
  PermissionSet,
  type PermissionGrants,
} from "@/src/shared-kernel/access";
import { maskIdentifier } from "@/src/shared-kernel/tax-ids";

import type { Role } from "../domain/role";
import type { SalaryType } from "../domain/staff-salary";
import type {
  MemberType,
  TeamMember,
  TeamMemberStatus,
} from "../domain/team-member";
import { pageHref } from "@/lib/page-href";

export type TeamMemberReadModel = {
  id: string;
  userId: string | null;
  name: string;
  /** Null for the Owner, and for a member left without one. */
  role: { id: string; name: string } | null;
  /** The Roles they hold besides `role` (ADR CM-0070). */
  additionalRoles: { id: string; name: string }[];
  mobile: string | null;
  email: string | null;
  address: string | null;
  /** `XXXXXXXX2346`; the full value only through reveal. */
  aadhaarMasked: string | null;
  panMasked: string | null;
  emergencyContact: string | null;
  /** The salary set-up (ADR CM-0033 §3). */
  salaryType: SalaryType;
  /** Paise; Response models null the amounts without Financial. */
  salaryPerDay: number | null;
  salaryPerMonth: number | null;
  overtimeWagePerHour: number;
  /** Decimal hours, like "8" or "9.5". */
  workingHoursPerDay: string;
  /** 0 = Sunday … 6 = Saturday. */
  weeklyHolidays: number[];
  memberType: MemberType;
  isOwner: boolean;
  status: TeamMemberStatus;
  projectIds: string[];
  /** What any of their Roles grants, read-only here; the Owner's is everything. */
  permissions: PermissionGrants;
  /**
   * Set password may be used (ADR CM-0030 §7): not the Owner, a mobile or
   * an email to sign in with (ADR CM-0062 §2), and either no User yet or a
   * User who belongs to no other Company.
   */
  canSetPassword: boolean;
  /** Their User also belongs to another Company. */
  inOtherCompany: boolean;
  /**
   * Someone else signs in with their email, so it does not sign them in
   * (ADR CM-0077). False while they have no User.
   */
  emailInUse: boolean;
  /** `/join/<token>` while Joining Pending; null otherwise. */
  invitePath: string | null;
  invitedAt: Date | null;
  joinedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** What a Team Member's view needs besides the record itself. */
export type TeamMemberLookups = {
  /** Live Roles of the Company by id. */
  roles: ReadonlyMap<string, Role>;
  /** Users who also belong to another Company. */
  usersInOtherCompanies: ReadonlySet<string>;
  /** Who signs in with an email, by the email in lower case. */
  usersByEmail: ReadonlyMap<string, string>;
};

export function toTeamMemberReadModel(
  member: TeamMember,
  lookups: TeamMemberLookups,
): TeamMemberReadModel {
  const { details } = member;
  const inOtherCompany =
    member.userId != null && lookups.usersInOtherCompanies.has(member.userId);
  const emailUser =
    details.email == null
      ? undefined
      : lookups.usersByEmail.get(details.email.toLowerCase());
  const role =
    member.roleId == null ? null : (lookups.roles.get(member.roleId) ?? null);
  const permissions = member.isOwner
    ? PermissionSet.everything()
    : PermissionSet.union(
        member.roleIds.flatMap((id) => lookups.roles.get(id)?.access ?? []),
      );
  return {
    id: member.id,
    userId: member.userId,
    name: details.name,
    role: role == null ? null : { id: role.id, name: role.name },
    additionalRoles: member.additionalRoleIds.flatMap((id) => {
      const held = lookups.roles.get(id);
      return held == null ? [] : [{ id: held.id, name: held.name }];
    }),
    mobile: details.mobile,
    email: details.email,
    address: details.address,
    aadhaarMasked:
      details.aadhaar == null ? null : maskIdentifier(details.aadhaar),
    panMasked: details.pan == null ? null : maskIdentifier(details.pan),
    emergencyContact: details.emergencyContact,
    salaryType: member.salary.type,
    salaryPerDay: member.salary.perDay,
    salaryPerMonth: member.salary.perMonth,
    overtimeWagePerHour: member.salary.overtimePerHour,
    workingHoursPerDay: member.salary.workingHoursPerDay,
    weeklyHolidays: [...member.salary.weeklyHolidays],
    memberType: member.memberType,
    isOwner: member.isOwner,
    status: member.status,
    projectIds: [...member.projectIds],
    permissions: permissions.toGrants(),
    canSetPassword:
      !member.isOwner &&
      (details.mobile != null || details.email != null) &&
      !inOtherCompany,
    inOtherCompany,
    emailInUse:
      member.userId != null && emailUser != null && emailUser !== member.userId,
    invitePath:
      member.status === "joining_pending" && member.inviteToken != null
        ? pageHref("/join/[token]", { token: member.inviteToken })
        : null,
    invitedAt: member.invitedAt,
    joinedAt: member.joinedAt,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}
