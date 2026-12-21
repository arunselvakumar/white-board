import {
  constructionOrigin,
  constructionTrustedOrigins,
} from "@repo/auth/construction/origin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PRODUCTION = "https://construction-management-peach.vercel.app";

describe("Construction Management origins (ADR CM-0064)", () => {
  beforeEach(() => {
    for (const name of [
      "BETTER_AUTH_URL",
      "VERCEL_ENV",
      "VERCEL_URL",
      "VERCEL_BRANCH_URL",
      "VERCEL_PROJECT_PRODUCTION_URL",
    ])
      vi.stubEnv(name, "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("serves production on the Vercel address", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_URL", "construction-management-abc123.vercel.app");

    expect(constructionOrigin()).toBe(PRODUCTION);
    expect(constructionTrustedOrigins()).toContain(PRODUCTION);
  });

  it("trusts the Vercel address in production even when BETTER_AUTH_URL names another origin", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", "https://web.white-board.io");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "web.white-board.io");

    expect(constructionOrigin()).toBe("https://web.white-board.io");
    expect(constructionTrustedOrigins()).toContain(PRODUCTION);
  });

  it("uses a preview's branch URL and does not trust production there", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv(
      "VERCEL_BRANCH_URL",
      "construction-management-git-fix-team.vercel.app",
    );

    expect(constructionOrigin()).toBe(
      "https://construction-management-git-fix-team.vercel.app",
    );
    expect(constructionTrustedOrigins()).not.toContain(PRODUCTION);
  });

  it("falls back to localhost:3002 in development", () => {
    expect(constructionOrigin()).toBe("http://localhost:3002");
    expect(constructionTrustedOrigins()).toEqual(["http://localhost:3002"]);
  });
});
