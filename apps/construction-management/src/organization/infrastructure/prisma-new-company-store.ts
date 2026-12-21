import type { Prisma, PrismaClient } from "@repo/construction-db";

import { recordAudit } from "@/src/shared-kernel/audit";
import { todayIn, type CalendarDate } from "@/src/shared-kernel/calendar-date";

import type { NewCompanyStore } from "../application/new-company-store";
import type { NewCompany } from "../domain/new-company";
import { insertDepartments } from "./prisma-department-repository";
import { insertRoles } from "./prisma-role-repository";
import type { PrismaTeamMemberRepository } from "./prisma-team-member-repository";

/**
 * Makes the Owner's Employee (ADR CM-0061 §4) inside the Company's
 * transaction. The labour context writes it; the composition root hands it
 * over, so this context never imports labour.
 */
export type OwnerEmployeeWriter = (
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    memberId: string;
    roleId: string;
    name: string;
    mobile: string | null;
    email: string | null;
    /** The day the Company was made, in its time zone. */
    joiningDate: CalendarDate;
    by: string;
    now: Date;
  },
) => Promise<void>;

function dayIn(timezone: string, now: Date): CalendarDate {
  try {
    return todayIn(timezone, now);
  } catch {
    return todayIn("Asia/Kolkata", now);
  }
}

export class PrismaNewCompanyStore implements NewCompanyStore {
  constructor(
    private readonly db: PrismaClient,
    private readonly members: PrismaTeamMemberRepository,
    private readonly ownerEmployee: OwnerEmployeeWriter,
  ) {}

  async create(company: NewCompany): Promise<void> {
    const details = company.details.value;
    const ownerId = company.owner.userId;
    await this.db.$transaction(async (tx) => {
      await tx.constructionOrganizationCompanyProfile.create({
        data: {
          id: company.profileId,
          workspaceId: company.workspaceId,
          name: details.name,
          mobile: details.mobile,
          email: details.email,
          country: details.country,
          currency: details.currency,
          isIndian: company.details.isIndian,
          gstin: details.gstin,
          pan: details.pan,
          address: details.address,
          timezone: details.timezone,
          createdAt: company.createdAt,
          updatedAt: company.createdAt,
          createdBy: ownerId,
          updatedBy: ownerId,
        },
      });
      // Departments first: seed Roles may be under one (ADR CM-0054).
      await insertDepartments(tx, company.departments);
      await insertRoles(tx, company.roles);
      await this.members.write(tx, company.ownerMember);
      const ownerRole = company.roles.find((role) => role.isOwner);
      if (ownerRole == null)
        throw new Error("A new Company has an Owner Role.");
      const owner = company.ownerMember;
      await this.ownerEmployee(tx, {
        workspaceId: company.workspaceId,
        memberId: owner.id,
        roleId: ownerRole.id,
        name: owner.details.name,
        mobile: owner.details.mobile,
        email: owner.details.email,
        joiningDate: dayIn(details.timezone, company.createdAt),
        by: ownerId,
        now: company.createdAt,
      });
      await recordAudit(tx, {
        workspaceId: company.workspaceId,
        actorUserId: ownerId,
        action: "company.created",
        entityType: "company",
        entityId: company.workspaceId,
        after: { ...details },
        occurredAt: company.createdAt,
      });
    });
  }
}
