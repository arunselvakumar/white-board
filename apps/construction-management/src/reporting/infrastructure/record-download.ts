import { prisma } from "@repo/construction-db";
import { logError } from "@repo/logging";

import { recordAudit } from "@/src/shared-kernel/audit";

/**
 * Who took a report or a backup out of the app, for the Owner's Feed (ADR
 * CM-0082 §5). A file that is ready is never held back because this failed.
 */
export async function recordDownload(input: {
  kind: "report_job" | "backup_job";
  id: string;
  workspaceId: string;
  projectId: string | null;
  fileName: string;
  by: string;
}): Promise<void> {
  try {
    await recordAudit(prisma, {
      workspaceId: input.workspaceId,
      actorUserId: input.by,
      action: `${input.kind}.downloaded`,
      entityType: input.kind,
      entityId: input.id,
      after: { name: input.fileName, projectId: input.projectId },
    });
  } catch (error) {
    logError("A download could not be recorded", error);
  }
}
