import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QueryHttpError } from "./http";
import { getQueryClient } from "./query-client";

function retries(error: Error): number {
  const retry = getQueryClient().getDefaultOptions().queries?.retry;
  if (typeof retry !== "function") throw new Error("No retry rule");
  let failures = 0;
  while (retry(failures, error)) failures += 1;
  return failures;
}

describe("the query client's retries", () => {
  // The browser's client; unit tests run in Node, like the server.
  beforeEach(() => {
    vi.stubGlobal("window", {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("never retries a prefetch on the server", () => {
    vi.unstubAllGlobals();
    expect(getQueryClient().getDefaultOptions().queries?.retry).toBe(false);
  });

  it("does not ask again for what the Role refused (ADR CM-0059)", () => {
    expect(
      retries(
        new QueryHttpError(403, { code: "PERMISSION_DENIED", message: "No" }),
      ),
    ).toBe(0);
  });

  it("tries other failures three more times", () => {
    expect(retries(new Error("Network"))).toBe(3);
    expect(
      retries(new QueryHttpError(500, { code: "INTERNAL", message: "Oops" })),
    ).toBe(3);
  });
});
