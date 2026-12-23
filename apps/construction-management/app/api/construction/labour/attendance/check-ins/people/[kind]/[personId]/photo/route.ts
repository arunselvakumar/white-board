import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { isResponse } from "@/app/api/_lib/require-session";
import { imageResponse } from "@/app/api/_lib/uploads";

import {
  ConstructionLabourCheckInPersonPhotoParamsModel,
  GetConstructionLabourCheckInRecordPhotoRequestModel,
} from "../../../../check-in-models";
import {
  checkInHandlers as handlers,
  requireCheckInAccess,
} from "../../../../handlers";

export const dynamic = "force-dynamic";

/**
 * The photo on an Employee's or Vendor's record, for the capture screen: for
 * a member with Attendance read on the Project, of someone on it, and for
 * the signed-in Employee, of themselves (ADR CM-0076). 404
 * `PHOTO_NOT_FOUND` when there is none.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ kind: string; personId: string }> },
): Promise<Response> {
  try {
    const { kind, personId } = parseOrThrow(
      ConstructionLabourCheckInPersonPhotoParamsModel.safeParse(
        await context.params,
      ),
    );
    const { projectId = null } = parseOrThrow(
      GetConstructionLabourCheckInRecordPhotoRequestModel.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    );
    const session = await requireCheckInAccess(request, "read", projectId, {
      kind,
      id: personId,
    });
    if (isResponse(session)) return session;
    return imageResponse(
      await handlers.recordPhoto(
        session.workspaceId,
        projectId,
        kind,
        personId,
      ),
    );
  } catch (error) {
    return mapError(error);
  }
}
