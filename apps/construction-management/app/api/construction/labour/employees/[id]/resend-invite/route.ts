import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { requireAccess } from "@/app/api/_lib/require-access";
import { isResponse } from "@/app/api/_lib/require-session";

import {
  EMPLOYEES_MENU,
  EmployeeIdParamsModel,
  toEmployeeResponse,
} from "../../employee-models";
import { employeeSignIns } from "../../handlers";

export const dynamic = "force-dynamic";

/**
 * Resend invite (ADR CM-0062 §2): a fresh invite link for an Employee whose
 * sign-in is Joining Pending, sent again. 409 `EMPLOYEE_NOT_INVITED`
 * otherwise; 409 `MEMBER_EMAIL_REQUIRED` when nothing can carry it.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await requireAccess(request, EMPLOYEES_MENU, "update");
    if (isResponse(session)) return session;
    const { id } = parseOrThrow(
      EmployeeIdParamsModel.safeParse(await context.params),
    );
    const updated = await employeeSignIns.resendInvite({
      workspaceId: session.workspaceId,
      id,
      by: session.userId,
    });
    return Response.json(toEmployeeResponse(updated, session.access));
  } catch (error) {
    return mapError(error);
  }
}
