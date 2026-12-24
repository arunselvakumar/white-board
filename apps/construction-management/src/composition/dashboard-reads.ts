import { prisma, type PrismaClient } from "@repo/construction-db";

import { ProjectDashboardKpis } from "@/src/reporting/application/dashboard-reads";
import { prismaDashboardSource } from "@/src/reporting/infrastructure/prisma-dashboard-source";

/**
 * The Project Dashboard's KPI tiles and Due Payments over the
 * `construction_reporting` views (CM-902).
 */
export function projectDashboardKpis(
  db: PrismaClient = prisma,
): ProjectDashboardKpis {
  return new ProjectDashboardKpis(prismaDashboardSource(db));
}
