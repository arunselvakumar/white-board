import type { CompanyAuthState } from "@repo/auth/construction/server";
import { Prisma, prisma } from "@repo/construction-db";
import { logError } from "@repo/logging";

import { postHogToken, release } from "@/src/analytics/posthog";
import {
  employeeBand,
  projectBand,
  type PageViewSettings,
} from "@/src/analytics/page-view-settings";
import { todayIn } from "@/src/shared-kernel/calendar-date";

type Row = {
  created_at: Date;
  plan: string | null;
  employees: number;
  projects: number;
};

/**
 * The project's token for a Session whose page views may be sent, else null:
 * analytics is off, the User turned it off, or White Board staff are signed in
 * as them.
 */
export function pageViewToken(session: {
  impersonated: boolean;
  user: { shareUsageData: boolean };
}): string | null {
  if (session.impersonated || !session.user.shareUsageData) return null;
  return postHogToken();
}

/**
 * What the browser needs to send page views (ADR CM-0081 §4), or null when it
 * must not. A failure here costs page views, never the page.
 */
export async function pageViewSettings(
  auth: CompanyAuthState,
): Promise<PageViewSettings | null> {
  if (!auth.isAuthenticated) return null;
  if (auth.workspaceId == null || auth.role == null) return null;
  const token = pageViewToken({
    impersonated: auth.impersonatedBy != null,
    user: auth.user,
  });
  if (token == null) return null;
  try {
    const [row] = await prisma.$queryRaw<Row[]>(Prisma.sql`
      SELECT w.created_at,
        (SELECT s.plan_code FROM construction_organization.subscriptions s
          WHERE s.workspace_id = w.id) AS plan,
        (SELECT COUNT(*)::int FROM construction_labour.employees e
          WHERE e.workspace_id = w.id AND e.deleted_at IS NULL
            AND e.is_active) AS employees,
        (SELECT COUNT(*)::int FROM construction_projects.projects p
          WHERE p.workspace_id = w.id AND p.deleted_at IS NULL) AS projects
      FROM identity.workspaces w
      WHERE w.id = ${auth.workspaceId}
    `);
    if (row === undefined) return null;
    return {
      token,
      userId: auth.userId,
      facts: {
        company_id: auth.workspaceId,
        role: auth.role,
        release: release(),
        plan: row.plan ?? "none",
        company_created_month: todayIn("Asia/Kolkata", row.created_at).slice(
          0,
          7,
        ),
        company_employees: employeeBand(row.employees),
        company_projects: projectBand(row.projects),
      },
    };
  } catch (error) {
    logError("Could not read what page views say about the Company", error);
    return null;
  }
}
