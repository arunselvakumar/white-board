import { mapError } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { defaultImportRole } from "@/src/labour/application/employee-columns";
import {
  XLSX_CONTENT_TYPE,
  employeeTemplate,
} from "@/src/labour/infrastructure/employee-workbook";

import { EMPLOYEES_MENU } from "../employee-models";
import { employee } from "../handlers";

export const dynamic = "force-dynamic";

/**
 * The sample Excel sheet for the Employee import: headers, one example
 * row (a Labour), and a Lists sheet with the Company's Departments, Roles,
 * Projects, Labour Categories and Grade Levels.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, EMPLOYEES_MENU, "read");
    if (isResponse(session)) return session;
    const lookups = await employee.lookups.all(session.workspaceId);
    const labour = defaultImportRole(lookups.roles);
    const bytes = await employeeTemplate({
      departments: lookups.departments.map((item) => item.name),
      // The Owner Role is never picked (ADR CM-0062 §3).
      roles: lookups.roles
        .filter((item) => !item.isOwner)
        .map((item) => item.name),
      projects: lookups.projects.map((item) => item.name),
      labourCategories: lookups.labourCategories
        .filter((item) => !item.disabled)
        .map((item) => item.name),
      grades: lookups.grades,
      example:
        labour == null
          ? null
          : { role: labour.name, department: labour.department?.name ?? null },
    });
    return new Response(bytes, {
      headers: {
        "content-type": XLSX_CONTENT_TYPE,
        "content-disposition":
          'attachment; filename="employee-import-sample.xlsx"',
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return mapError(error);
  }
}
