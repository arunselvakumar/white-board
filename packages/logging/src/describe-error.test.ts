import { describe, expect, it } from "vitest";

import { describeError } from "./describe-error";

function named(name: string, message: string, extra: object = {}): Error {
  return Object.assign(new Error(message), { name, ...extra });
}

describe("describeError", () => {
  it("keeps the type, code, message and frames", () => {
    const description = describeError(
      named("ClassServiceError", "The meeting did not start", {
        code: "CLASS_PROVIDER_UNAVAILABLE",
      }),
    );
    expect(description).toMatchObject({
      type: "ClassServiceError",
      code: "CLASS_PROVIDER_UNAVAILABLE",
      message: "The meeting did not start",
    });
    expect(description.stack).toMatch(/^at /);
  });

  it("keeps the message out of the stack, where it is not redacted", () => {
    const description = describeError(new Error("asha@example.com is taken"));
    expect(description.message).toBe("[email] is taken");
    expect(description.stack).not.toContain("asha");
  });

  it("logs the reason of a Prisma error, never the call's values", () => {
    const description = describeError(
      named(
        "PrismaClientValidationError",
        '\nInvalid `prisma.student.create()` invocation:\n\n{\n  data: {\n    name: "Asha Rao",\n    phone: "+919876543210"\n  }\n}\n\nArgument `workspaceId` is missing.',
        { code: "P2012" },
      ),
    );
    expect(description.message).toBe("Argument `workspaceId` is missing.");
    expect(JSON.stringify(description)).not.toMatch(/Asha|98765/);
  });

  it("drops the values Postgres names in a unique violation", () => {
    expect(
      describeError(new Error("Key (email)=(asha@example.com) already exists."))
        .message,
    ).toBe("Key (email)=([redacted]) already exists.");
  });

  it("drops the text JSON.parse could not read", () => {
    let error: unknown;
    try {
      JSON.parse('Asha Rao, "9876543210"');
    } catch (caught) {
      error = caught;
    }
    expect(JSON.stringify(describeError(error))).not.toMatch(/Asha|98765/);
  });

  it.each([
    ["signed URL", "GET https://blob.test/a.pdf?sig=abc123 failed", "abc123"],
    ["relative URL", "Bad callback: /join?token=abc123", "abc123"],
    ["mobile", "Could not text +919876543210", "9876543210"],
    ["spaced Aadhaar", "1234 5678 9012 is not valid", "5678"],
    ["bearer token", "Bad header: Bearer eyJhbGci.abc", "eyJhbGci"],
  ])("redacts a %s", (_what, message, secret) => {
    expect(describeError(new Error(message)).message).not.toContain(secret);
  });

  it("leaves ids readable", () => {
    const id = "01234567-8901-7234-8567-890123456789";
    expect(describeError(new Error(`No batch ${id}`)).message).toContain(id);
  });

  it("describes the cause and values that are not errors", () => {
    expect(
      describeError(
        new Error("Email failed", {
          cause: named("TypeError", "fetch failed", { code: "ECONNRESET" }),
        }),
      ),
    ).toMatchObject({
      causeType: "TypeError",
      causeCode: "ECONNRESET",
      causeMessage: "fetch failed",
    });
    expect(describeError("timed out")).toEqual({
      type: "string",
      message: "timed out",
    });
    expect(describeError(undefined)).toEqual({ type: "undefined" });
  });
});
