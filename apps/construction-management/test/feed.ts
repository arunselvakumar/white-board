import { prisma, type Prisma } from "@repo/construction-db";

import { newId } from "@/src/shared-kernel/ids";

let latest = 0;

/** Now, and always after the last one, so entries keep the order written in. */
function next(): Date {
  latest = Math.max(Date.now(), latest + 1);
  return new Date(latest);
}

/** One audited change, as a command records it; returns the record's id. */
export async function audited(
  company: { workspaceId: string; userId: string },
  change: {
    action: string;
    entityType: string;
    entityId?: string;
    before?: Prisma.InputJsonObject;
    after?: Prisma.InputJsonObject;
    by?: string;
    at?: Date;
  },
): Promise<string> {
  const entityId = change.entityId ?? newId();
  await prisma.constructionOrganizationAuditEvent.create({
    data: {
      id: newId(),
      workspaceId: company.workspaceId,
      actorUserId: change.by ?? company.userId,
      action: change.action,
      entityType: change.entityType,
      entityId,
      before: change.before,
      after: change.after,
      occurredAt: change.at ?? next(),
    },
  });
  return entityId;
}

/** Puts a Team Member on these Projects. */
export async function assignProjects(
  memberId: string,
  projectIds: readonly string[],
): Promise<void> {
  await prisma.constructionOrganizationTeamMemberProject.createMany({
    data: projectIds.map((projectId) => ({ memberId, projectId })),
  });
}
