import { describe, expect, it } from "vitest";

import {
  looksLikeMobile,
  signInIdentifier,
  signInIdentifierProblem,
} from "./sign-in-identifier";

describe("the sign-in field (ADR CM-0079)", () => {
  it.each(["ravi@anugraha.in", " ravi@anugraha.in ", "9876543210@gmail.com"])(
    "takes %s as an email",
    (typed) => {
      expect(signInIdentifier(typed)).toEqual({
        kind: "email",
        email: typed.trim(),
      });
      expect(signInIdentifierProblem(typed)).toBeNull();
    },
  );

  it.each([
    "9876543210",
    " 98765 43210 ",
    "+91 98765-43210",
    "09876543210",
    "919876543210",
  ])("takes %s as a mobile", (typed) => {
    expect(signInIdentifier(typed)).toEqual({
      kind: "mobile",
      mobile: "+919876543210",
    });
    expect(signInIdentifierProblem(typed)).toBeNull();
  });

  it.each([
    ["", "Enter your email or mobile number"],
    ["   ", "Enter your email or mobile number"],
    ["ravi@", "Enter a valid email address"],
    ["98765@43210", "Enter a valid email address"],
    ["987654321", "Enter a valid 10-digit mobile number"],
    ["98765432101", "Enter a valid 10-digit mobile number"],
    ["+971 50 123 4567", "Enter a valid 10-digit mobile number"],
    ["ravi", "Enter your email or 10-digit mobile number"],
    ["ravi9876543210", "Enter your email or 10-digit mobile number"],
  ])("explains what is wrong with “%s”", (typed, problem) => {
    expect(signInIdentifier(typed)).toBeNull();
    expect(signInIdentifierProblem(typed)).toBe(problem);
  });

  it("tells a half-typed mobile from an email", () => {
    expect(looksLikeMobile("98765")).toBe(true);
    expect(looksLikeMobile("+91 98")).toBe(true);
    expect(looksLikeMobile("")).toBe(false);
    expect(looksLikeMobile("98765@")).toBe(false);
    expect(looksLikeMobile("ravi98")).toBe(false);
  });
});
