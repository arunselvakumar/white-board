import { accounts } from "@repo/auth/construction/server";
import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import {
  isResponse,
  requireCompanySession,
  requireUserSession,
} from "@/app/api/_lib/require-session";
import { pageViewToken } from "@/src/composition/page-views";

import {
  SetConstructionOrganizationMyUsageDataRequestModel,
  type GetConstructionOrganizationMyUsageDataResponseModel,
} from "./usage-data-models";

export const dynamic = "force-dynamic";

/**
 * Whether the browser may send page views now. It asks before each one: an open
 * page keeps the settings it was loaded with.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireCompanySession(request);
    if (isResponse(session)) return session;
    const body: GetConstructionOrganizationMyUsageDataResponseModel = {
      sendPageViews: pageViewToken(session) != null,
    };
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}

/** Turns the User's own Share usage data on or off. */
export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireUserSession(request);
    if (isResponse(session)) return session;
    const { share } = parseOrThrow(
      SetConstructionOrganizationMyUsageDataRequestModel.safeParse(
        await request.json(),
      ),
    );
    await accounts.setShareUsageData(session.userId, share);
    return new Response(null, { status: StatusCodes.NO_CONTENT });
  } catch (error) {
    return mapError(error);
  }
}
