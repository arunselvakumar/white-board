import { StatusCodes } from "http-status-codes";

import { can } from "@/src/shared-kernel/access";

import { jsonError } from "./json-error";
import { requireAccess, type AccessSession } from "./require-access";
import { isResponse } from "./require-session";

/** The Feed needs Feed Read and Project Read (ADR CM-0080 §2). */
export async function requireFeedAccess(
  request: Request,
): Promise<AccessSession | Response> {
  const session = await requireAccess(request, "reporting.feed", "read");
  if (isResponse(session)) return session;
  if (!can(session.access, "projects.project", "read"))
    return jsonError(
      StatusCodes.FORBIDDEN,
      "PERMISSION_DENIED",
      "The Feed shows your Projects' Activity. Ask the Owner for View on Project.",
    );
  return session;
}
