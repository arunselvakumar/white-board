import { outbox } from "@repo/auth/construction/testing";
import { prisma } from "@repo/construction-db";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { POST as createCompany } from "@/app/api/construction/organization/companies/route";
import { POST as signOutOthers } from "@/app/api/construction/organization/me/devices/sign-out-others/route";
import { createAccountActivityHandlers } from "@/src/organization/infrastructure/create-account-handlers";
import { CHROME_ON_ANDROID, sessionIdOf, signInAgain } from "@/test/accounts";
import { jsonRequest, memberWith, ownerWithCompany } from "@/test/companies";
import {
  lastEmailCodeFor,
  postAuth,
  sessionCookie,
  TEST_ORIGIN,
  TEST_PASSWORD,
} from "@/test/sessions";

const NEW_PASSWORD = "my-own-pass-5678";
const COMPANIES = `${TEST_ORIGIN}/api/construction/organization/companies`;

/** What the Company's audit trail holds about people's sign-ins, in order. */
async function trail(workspaceId: string) {
  const events = await prisma.constructionOrganizationAuditEvent.findMany({
    where: {
      workspaceId,
      entityType: "team_member",
      OR: [
        { action: { contains: "sign" } },
        { action: { contains: "password" } },
      ],
    },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });
  return events.map((event) => event.action.replace("team_member.", ""));
}

async function secondCompany(cookie: string): Promise<string> {
  const created = await createCompany(
    jsonRequest(COMPANIES, cookie, { name: "Second Builders", country: "IN" }),
  );
  return ((await created.json()) as { id: string }).id;
}

function open(cookie: string, organizationId: string) {
  return postAuth("/organization/set-active", { organizationId }, cookie);
}

describe("sign-ins in the audit trail (ADR CM-0082 §4)", () => {
  it("records a sign-in once for a session, in the Company it opened", async () => {
    const owner = await ownerWithCompany();
    const before = await trail(owner.workspaceId);
    expect(before).toEqual(["signed_in"]);

    const phone = await signInAgain(owner.email, CHROME_ON_ANDROID);
    // Nothing until the session opens a Company.
    expect(await trail(owner.workspaceId)).toEqual(before);
    await Promise.all([
      open(phone.cookie, owner.workspaceId),
      open(phone.cookie, owner.workspaceId),
    ]);
    await open(phone.cookie, owner.workspaceId);
    expect(await trail(owner.workspaceId)).toEqual(["signed_in", "signed_in"]);
  });

  it("never tells one Company about work in another", async () => {
    const owner = await ownerWithCompany();
    const second = await secondCompany(owner.cookie);
    const session = await signInAgain(owner.email);
    await open(session.cookie, owner.workspaceId);
    await postAuth("/sign-out", {}, session.cookie);
    expect(await trail(owner.workspaceId)).toEqual([
      "signed_in",
      "signed_in",
      "signed_out",
    ]);
    expect(await trail(second)).toEqual(["signed_in"]);
  });

  it("leaves White Board staff out", async () => {
    const owner = await ownerWithCompany();
    const staff = await signInAgain(owner.email);
    await prisma.identitySession.update({
      where: { id: staff.sessionId },
      data: { impersonatedBy: "staff@white-board.io" },
    });
    await open(staff.cookie, owner.workspaceId);
    await postAuth("/sign-out", {}, staff.cookie);
    expect(await trail(owner.workspaceId)).toEqual(["signed_in"]);
  });

  it("records the other devices signed out", async () => {
    const owner = await ownerWithCompany();
    await signInAgain(owner.email);
    const response = await signOutOthers(
      jsonRequest(
        `${TEST_ORIGIN}/api/construction/organization/me/devices/sign-out-others`,
        owner.cookie,
        {},
      ),
    );
    expect(response.ok).toBe(true);
    expect(await trail(owner.workspaceId)).toEqual([
      "signed_in",
      "other_devices_signed_out",
    ]);
  });
});

describe("passwords in the audit trail (ADR CM-0082 §4)", () => {
  it("records a change in every Company, and not the session that replaces it as a sign-in", async () => {
    const owner = await ownerWithCompany();
    const second = await secondCompany(owner.cookie);
    const changed = await postAuth(
      "/change-password",
      {
        currentPassword: TEST_PASSWORD,
        newPassword: NEW_PASSWORD,
        revokeOtherSessions: true,
      },
      owner.cookie,
    );
    expect(changed.status).toBe(StatusCodes.OK);
    const cookie = sessionCookie(changed);
    expect(await sessionIdOf(cookie)).not.toBe("");
    await open(cookie, owner.workspaceId);
    await open(cookie, second);
    for (const company of [owner.workspaceId, second])
      expect(await trail(company)).toEqual(["signed_in", "password_changed"]);
  });

  it("records nothing when the change was refused", async () => {
    const owner = await ownerWithCompany();
    await postAuth(
      "/change-password",
      { currentPassword: "not-the-password", newPassword: NEW_PASSWORD },
      owner.cookie,
    );
    expect(await trail(owner.workspaceId)).toEqual(["signed_in"]);
  });

  it("records a reset with the emailed code, and never the password", async () => {
    const owner = await ownerWithCompany();
    outbox.length = 0;
    await postAuth("/email-otp/request-password-reset", { email: owner.email });
    const reset = await postAuth("/email-otp/reset-password", {
      email: owner.email,
      otp: lastEmailCodeFor(owner.email),
      password: NEW_PASSWORD,
    });
    expect(reset.status).toBe(StatusCodes.OK);
    expect(await trail(owner.workspaceId)).toEqual([
      "signed_in",
      "password_reset",
    ]);
    const events = await prisma.constructionOrganizationAuditEvent.findMany({
      where: { workspaceId: owner.workspaceId },
    });
    expect(JSON.stringify(events)).not.toContain(NEW_PASSWORD);
  });

  it("records a wrong password once in a while, and nothing for a stranger", async () => {
    const owner = await ownerWithCompany();
    const member = await memberWith(owner, {});
    const wrong = (email: string) =>
      postAuth("/sign-in/email", { email, password: "wrong-pass-1" });
    const failures = async () =>
      (await trail(owner.workspaceId)).filter((a) => a === "sign_in_failed");

    for (let tries = 0; tries < 3; tries += 1)
      expect((await wrong(member.email)).status).toBe(StatusCodes.UNAUTHORIZED);
    await wrong("nobody@example.test");
    expect(await failures()).toHaveLength(1);

    const later = createAccountActivityHandlers({
      clock: () => new Date(Date.now() + 11 * 60 * 1000),
    });
    await later.signInFailed({ email: member.email }, null);
    expect(await failures()).toHaveLength(2);
  });
});
