import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";
import { createAttendanceRegisterHandlers } from "@/src/labour/infrastructure/prisma-attendance-register";
import { can } from "@/src/shared-kernel/access";

import { companyScope } from "../../handlers";
import {
  ListConstructionLabourAttendanceRegisterRequestModel,
  toAttendanceRegisterResponse,
} from "./register-models";

export const dynamic = "force-dynamic";

const register = createAttendanceRegisterHandlers();

/**
 * The attendance list (ADR CM-0058): on one date every Employee the viewer
 * may see, marked or not; over a range the marked days, newest first. In
 * and Out, how long, and where each was recorded. No amounts. Needs
 * Attendance read; Employees on no Project need Employees read too.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireAccess(request, "labour.attendance", "read");
    if (isResponse(session)) return session;
    const { limit, after, ...filter } = parseOrThrow(
      ListConstructionLabourAttendanceRegisterRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const page = await register.list(
      session.workspaceId,
      companyScope(session.access),
      filter,
      { limit, after },
    );
    return Response.json(
      toAttendanceRegisterResponse(
        page,
        can(session.access, "labour.attendance", "export"),
      ),
    );
  } catch (error) {
    return mapError(error);
  }
}
