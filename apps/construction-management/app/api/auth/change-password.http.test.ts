import { prisma } from "@repo/construction-db";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { sessionIdOf, signInAgain } from "@/test/accounts";
import { ownerWithCompany } from "@/test/companies";
import { postAuth, TEST_PASSWORD } from "@/test/sessions";

const NEW_PASSWORD = "my-own-pass-5678";

async function signInStatus(email: string, password: string): Promise<number> {
  return (await postAuth("/sign-in/email", { email, password })).status;
}

describe("Change Password from the account menu", () => {
  it("changes the password and keeps this session in its Active Company", async () => {
    const owner = await ownerWithCompany();
    const sessionId = await sessionIdOf(owner.cookie);

    const changed = await postAuth(
      "/change-password",
      {
        currentPassword: TEST_PASSWORD,
        newPassword: NEW_PASSWORD,
        revokeOtherSessions: false,
      },
      owner.cookie,
    );
    expect(changed.status).toBe(StatusCodes.OK);
    await expect(
      prisma.identitySession.findUnique({
        where: { id: sessionId },
        select: { activeOrganizationId: true },
      }),
    ).resolves.toEqual({ activeOrganizationId: owner.workspaceId });

    expect(await signInStatus(owner.email, TEST_PASSWORD)).toBe(
      StatusCodes.UNAUTHORIZED,
    );
    expect(await signInStatus(owner.email, NEW_PASSWORD)).toBe(StatusCodes.OK);
  });

  it("refuses a wrong current password, the same password again and a short one", async () => {
    const owner = await ownerWithCompany();
    const other = await signInAgain(owner.email);
    const attempt = async (currentPassword: string, newPassword: string) => {
      const response = await postAuth(
        "/change-password",
        { currentPassword, newPassword, revokeOtherSessions: false },
        owner.cookie,
      );
      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
      return ((await response.json()) as { code?: string }).code;
    };

    expect(await attempt("not-the-password", NEW_PASSWORD)).toBe(
      "INVALID_PASSWORD",
    );
    expect(await attempt(TEST_PASSWORD, TEST_PASSWORD)).toBe(
      "PASSWORD_UNCHANGED",
    );
    expect(await attempt(TEST_PASSWORD, "short")).toBe("PASSWORD_TOO_SHORT");

    expect(await signInStatus(owner.email, TEST_PASSWORD)).toBe(StatusCodes.OK);
    await expect(
      prisma.identitySession.count({ where: { id: other.sessionId } }),
    ).resolves.toBe(1);
  });

  it("needs a signed-in User", async () => {
    const response = await postAuth("/change-password", {
      currentPassword: TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
  });
});
