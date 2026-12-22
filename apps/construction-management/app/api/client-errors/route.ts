import { getCompanyAuth } from "@repo/auth/construction/server";
import { clientErrorsHandler } from "@repo/logging/client-errors";

export const dynamic = "force-dynamic";

/**
 * Errors the browser caught, written to the server's logs (root ADR-0057).
 * No Session is needed: sign-in screens fail too. Not a product API, so like
 * `/api/auth` it is not on `/api/docs`.
 */
export const POST = clientErrorsHandler({
  caller: async () => {
    const state = await getCompanyAuth();
    return { ...state, impersonated: state.impersonatedBy != null };
  },
});
