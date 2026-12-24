import { prisma, type Prisma, type PrismaClient } from "@repo/construction-db";

import { recordAudit, type AuditEvent } from "@/src/shared-kernel/audit";

import type {
  AccountActivityStore,
  Membership,
  SignInName,
} from "../application/account-activity";

type Db = Prisma.TransactionClient;

/** Events that carry the session a Company was opened with. */
const OPENING_ACTIONS = [
  "team_member.signed_in",
  "team_member.password_changed",
];

/** Sign-ins and passwords in `construction_organization.audit_events`. */
export class PrismaAccountActivityStore implements AccountActivityStore {
  constructor(private readonly db: PrismaClient = prisma) {}

  async memberships(userId: string): Promise<Membership[]> {
    const members = await this.db.constructionOrganizationTeamMember.findMany({
      where: { userId, status: "active", deletedAt: null },
      select: { id: true, workspaceId: true },
    });
    return members.map((member) => ({
      workspaceId: member.workspaceId,
      memberId: member.id,
    }));
  }

  async findUser(name: SignInName): Promise<string | null> {
    const user = await this.db.identityUser.findFirst({
      where:
        "email" in name
          ? { email: name.email.trim().toLowerCase() }
          : { phoneNumber: name.mobile },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  async openedBy(
    memberships: readonly Membership[],
    sessionId: string,
  ): Promise<Membership[]> {
    const opened: Membership[] = [];
    for (const membership of memberships)
      if (await this.isOpened(this.db, membership, sessionId))
        opened.push(membership);
    return opened;
  }

  record(event: AuditEvent): Promise<void> {
    return recordAudit(this.db, event);
  }

  recordSignIn(event: AuditEvent, sessionId: string): Promise<void> {
    const membership = {
      workspaceId: event.workspaceId,
      memberId: event.entityId,
    };
    return this.recordUnless(event, (tx) =>
      this.isOpened(tx, membership, sessionId),
    );
  }

  recordUnlessSince(event: AuditEvent, since: Date): Promise<void> {
    return this.recordUnless(event, async (tx) => {
      const found = await tx.constructionOrganizationAuditEvent.findFirst({
        where: {
          workspaceId: event.workspaceId,
          entityType: event.entityType,
          entityId: event.entityId,
          action: event.action,
          occurredAt: { gt: since },
        },
        select: { id: true },
      });
      return found != null;
    });
  }

  /** Two requests at once record one event: they wait for each other. */
  private async recordUnless(
    event: AuditEvent,
    isKnown: (tx: Db) => Promise<boolean>,
  ): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${`account_activity:${event.entityId}`}, 0))`;
      if (!(await isKnown(tx))) await recordAudit(tx, event);
    });
  }

  private async isOpened(
    db: Db,
    membership: Membership,
    sessionId: string,
  ): Promise<boolean> {
    const found = await db.constructionOrganizationAuditEvent.findFirst({
      where: {
        workspaceId: membership.workspaceId,
        entityType: "team_member",
        entityId: membership.memberId,
        action: { in: OPENING_ACTIONS },
        after: { path: ["sessionId"], equals: sessionId },
      },
      select: { id: true },
    });
    return found != null;
  }
}
