import { mapError } from "@/app/api/_lib/map-error";
import {
  isResponse,
  requireCompanySession,
} from "@/app/api/_lib/require-session";
import { loadMenuAccess } from "@/src/composition/menu-access";

import type { GetConstructionOrganizationMyMenuAccessResponseModel } from "./get-my-menu-access-response-model";

export const dynamic = "force-dynamic";

/** What the caller's own Role opens: any Team Member, for the menus. */
export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireCompanySession(request);
    if (isResponse(session)) return session;
    const { access } = await loadMenuAccess(session);
    const body: GetConstructionOrganizationMyMenuAccessResponseModel = access;
    return Response.json(body);
  } catch (error) {
    return mapError(error);
  }
}
