import { constructionAuthRouteHandlers } from "@repo/auth/construction/server";
import { logError } from "@repo/logging";

import { withAccountActivity } from "@/app/api/_lib/account-activity";
import { deletePushSubscriptionsOfSessions } from "@/src/composition/push-subscriptions";

export const { GET } = constructionAuthRouteHandlers;

const BASE_PATH = "/api/auth";

/**
 * Better Auth's routes, with sign-ins and passwords recorded for the Feed
 * (ADR CM-0082 §4). Signing out also deletes that session's web push
 * subscriptions, so a signed-out browser stops getting
 * notifications.
 */
export async function POST(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname.slice(BASE_PATH.length);
  const { response, auth } = await withAccountActivity(
    request,
    path,
    constructionAuthRouteHandlers.POST,
  );
  if (path === "/sign-out" && response.ok && auth?.sessionId != null)
    try {
      await deletePushSubscriptionsOfSessions([auth.sessionId]);
    } catch (error) {
      logError("Sign-out could not delete push subscriptions", error);
    }
  return response;
}
