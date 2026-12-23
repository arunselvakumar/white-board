import {
  constructionAuthRouteHandlers,
  getCompanyAuthFromHeaders,
} from "@repo/auth/construction/server";
import { logError } from "@repo/logging";

import { deletePushSubscriptionsOfSessions } from "@/src/composition/push-subscriptions";

export const { GET } = constructionAuthRouteHandlers;

/**
 * Better Auth's routes. Signing out also deletes that session's web push
 * subscriptions, so a signed-out browser stops getting
 * notifications.
 */
export async function POST(request: Request): Promise<Response> {
  if (!new URL(request.url).pathname.endsWith("/sign-out"))
    return constructionAuthRouteHandlers.POST(request);
  const { sessionId } = await getCompanyAuthFromHeaders(request.headers);
  const response = await constructionAuthRouteHandlers.POST(request);
  if (response.ok && sessionId != null)
    try {
      await deletePushSubscriptionsOfSessions([sessionId]);
    } catch (error) {
      logError("Sign-out could not delete push subscriptions", error);
    }
  return response;
}
