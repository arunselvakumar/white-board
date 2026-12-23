import { reportClientError } from "@repo/logging/browser";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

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
