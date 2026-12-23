import { protectCompany } from "@repo/auth/construction/server";
import { prisma } from "@repo/construction-db";

import { companyTimezone } from "@/src/shared-kernel/company-today";

/**
 * The Company's time zone, for a page whose dates must be checked against
 * the same "today" as the API's, wherever the browser is.
 */
export async function viewerTimeZone(): Promise<string> {
  const { workspaceId } = await protectCompany();
  return workspaceId == null
    ? "Asia/Kolkata"
    : companyTimezone(prisma, workspaceId);
}
