import { accounts } from "@repo/auth/construction/server";
import { StatusCodes } from "http-status-codes";

import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { isResponse, requireUserSession } from "@/app/api/_lib/require-session";

import { SetConstructionOrganizationMyUsageDataRequestModel } from "./usage-data-models";

export const dynamic = "force-dynamic";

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
