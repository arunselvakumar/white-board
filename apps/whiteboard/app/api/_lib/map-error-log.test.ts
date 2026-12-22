import { withLogLine } from "@repo/logging";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { mapError, parseOrThrow } from "./map-error";

/** What is logged for a request that ends in `handle`. */
async function logged(handle: () => Response): Promise<string> {
  await withLogLine("Test", (line) => {
    handle();
    // Only a failed line is written to `console.error` in tests.
    line.set("statusSeen", true).fail(undefined);
    return Promise.resolve();
  });
  return JSON.stringify(vi.mocked(console.error).mock.calls);
}

describe("mapError's log line", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("carries an unexpected error, which the response does not", async () => {
    const error = new Error("No database");
    const response = await withLogLine("Test", () =>
      Promise.resolve(mapError(error)),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("No database");
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^Test failed/),
      expect.objectContaining({ outcome: "failed" }),
      error,
    );
  });

  it("names the fields a request got wrong, never their values", async () => {
    const Model = z.object({ phone: z.string().max(10), kind: z.enum(["a"]) });
    const line = await logged(() => {
      try {
        parseOrThrow(
          Model.safeParse({ phone: "98765432109876", kind: "Asha Rao" }),
        );
      } catch (error) {
        return mapError(error);
      }
      throw new Error("Expected a refusal.");
    });
    expect(line).toContain("phone (too_big), kind (invalid_value)");
    expect(line).not.toMatch(/Asha|98765/);
  });

  it("copies only ids from a request it accepts", async () => {
    const id = "0193b7a2-6c1e-7f00-8a11-2b3c4d5e6f70";
    const Model = z.object({ batchId: z.string(), name: z.string() });
    const line = await logged(() => {
      parseOrThrow(Model.safeParse({ batchId: id, name: "Asha Rao" }));
      return new Response();
    });
    expect(line).toContain(id);
    expect(line).not.toContain("Asha");
  });
});
