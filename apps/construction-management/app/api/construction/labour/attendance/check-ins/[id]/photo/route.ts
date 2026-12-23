import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import {
  isResponse,
  requireCompanySession,
} from "@/app/api/_lib/require-session";
import { imageResponse } from "@/app/api/_lib/uploads";

import { ConstructionLabourCheckInParamsModel } from "../../check-in-models";
import {
  checkInHandlers as handlers,
  requireCheckInAccess,
} from "../../handlers";

export const dynamic = "force-dynamic";

/**
 * The photo taken with a check-in entry, privately cached. 404
 * `PHOTO_NOT_FOUND` once retention removed it (90 days), and
 * `CHECK_IN_NOT_FOUND` for another Company's entry. Needs Attendance read
 * on the entry's Project, or that the entry is the signed-in Employee's
 * own (ADR CM-0076).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = parseOrThrow(
      ConstructionLabourCheckInParamsModel.safeParse(await context.params),
    );
    const signedIn = await requireCompanySession(request);
    if (isResponse(signedIn)) return signedIn;
    const entry = await handlers.find(signedIn.workspaceId, id);
    const session = await requireCheckInAccess(
      request,
      "read",
      entry.projectId,
      { kind: entry.kind, id: entry.personId },
    );
    if (isResponse(session)) return session;
    return imageResponse(await handlers.photo(session.workspaceId, id));
  } catch (error) {
    return mapError(error);
  }
}
