import { reportClientError } from "@repo/logging/browser";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { isPermissionDenied } from "./http";

/** Failed requests are reported already; this finds bugs around them. */
function reportQueryError(error: unknown): void {
  reportClientError(error, { kind: "query" });
}

function makeQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportQueryError }),
    mutationCache: new MutationCache({ onError: reportQueryError }),
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        refetchOnWindowFocus: false,
        // On the server a failed prefetch is never tried again. In the
        // browser, asking again does not change what the Role allows.
        retry:
          typeof window === "undefined"
            ? false
            : (failures, error) => !isPermissionDenied(error) && failures < 3,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient(): QueryClient {
  if (typeof window === "undefined") {
    return makeQueryClient();
  }

  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}
