import { QueryClient } from "@tanstack/react-query";

import { isPermissionDenied } from "./http";

function makeQueryClient(): QueryClient {
  return new QueryClient({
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
