import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { attendanceRegisterWorkbook } from "@/src/labour/infrastructure/attendance-register-workbook";
import { XLSX_CONTENT_TYPE } from "@/src/labour/infrastructure/employee-workbook";
import { createAttendanceRegisterHandlers } from "@/src/labour/infrastructure/prisma-attendance-register";

import { companyScope } from "../../../handlers";
import { ExportConstructionLabourAttendanceRegisterRequestModel } from "../register-models";

export const dynamic = "force-dynamic";

const register = createAttendanceRegisterHandlers();

/**
 * The attendance list as Excel, with the same filters and every row (ADR
 * CM-0058). Needs Attendance export.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, "labour.attendance", "export");
    if (isResponse(session)) return session;
    const filter = parseOrThrow(
      ExportConstructionLabourAttendanceRegisterRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const page = await register.list(
      session.workspaceId,
      companyScope(session.access),
      filter,
      { limit: null },
    );
    const name =
      page.from === page.to ? page.from : `${page.from}-to-${page.to}`;
    return new Response(await attendanceRegisterWorkbook(page), {
      headers: {
        "content-type": XLSX_CONTENT_TYPE,
        "content-disposition": `attachment; filename="attendance-${name}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return mapError(error);
  }
}
