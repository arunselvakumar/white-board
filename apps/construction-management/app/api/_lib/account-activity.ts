import {
  getCompanyAuthFromHeaders,
  normalizeMobile,
  type CompanyAuthState,
} from "@repo/auth/construction/server";
import { prisma } from "@repo/construction-db";
import { logError } from "@repo/logging";
import { StatusCodes } from "http-status-codes";
import { after } from "next/server";

import { accountActivity } from "@/src/composition/account";
import type { SignInName } from "@/src/organization/application/account-activity";

/**
 * Hands what Better Auth's routes do to the audit trail (ADR CM-0082 §4).
 * Recording never fails or changes the request it is about.
 */

async function quietly(what: string, record: () => Promise<void>) {
  try {
    await record();
  } catch (error) {
    logError(`${what} could not be recorded`, error);
  }
}

/** The session made a Company active: its first time there is a sign-in. */
export async function recordCompanyOpened(
  requestHeaders: Headers,
  workspaceId: string,
): Promise<void> {
  await quietly("A sign-in", async () => {
    const auth = await getCompanyAuthFromHeaders(requestHeaders);
    if (auth.userId == null) return;
    await accountActivity.companyOpened({
      userId: auth.userId,
      sessionId: auth.sessionId,
      workspaceId,
      userAgent: requestHeaders.get("user-agent"),
      byStaff: auth.impersonatedBy != null,
    });
  });
}

/** Devices signed out from My Profile, or after a password change. */
export async function recordDevicesSignedOut(
  requestHeaders: Headers,
  which: "one" | "others",
): Promise<void> {
  await quietly("A device sign-out", async () => {
    const auth = await getCompanyAuthFromHeaders(requestHeaders);
    if (auth.userId == null) return;
    await accountActivity.devicesSignedOut({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      which,
    });
  });
}

type Body = Record<string, unknown>;

async function jsonOf(message: Request | Response): Promise<Body> {
  try {
    const body: unknown = await message.clone().json();
    return body != null && typeof body === "object" ? (body as Body) : {};
  } catch {
    return {};
  }
}

function signInName(body: Body): SignInName | null {
  if (typeof body["email"] === "string") return { email: body["email"] };
  const mobile = body["phoneNumber"];
  return typeof mobile === "string"
    ? { mobile: normalizeMobile(mobile) ?? mobile }
    : null;
}

async function sessionIdOf(token: unknown): Promise<string | null> {
  if (typeof token !== "string") return null;
  const session = await prisma.identitySession.findUnique({
    where: { token },
    select: { id: true },
  });
  return session?.id ?? null;
}

/**
 * Runs once the response is sent, so how long a refused sign-in takes does
 * not tell whether the User exists. Outside a request (HTTP tests) it runs
 * at once.
 */
async function afterResponse(task: () => Promise<void>): Promise<void> {
  try {
    after(task);
  } catch {
    await task();
  }
}

/** Their session is gone once Better Auth has answered. */
const NEEDS_SESSION = ["/sign-out", "/change-password"];

type Finished = {
  /** Read before Better Auth consumed the request. */
  body: Body;
  /** The session the request came with, on a path in `NEEDS_SESSION`. */
  auth: CompanyAuthState | null;
  response: Response;
  headers: Headers;
};

const RECORDED: Readonly<
  Record<string, (done: Finished) => Promise<void> | void>
> = {
  "/sign-in/email": failedSignIn,
  "/sign-in/phone-number": failedSignIn,
  "/sign-out": ({ auth, response }) => {
    if (!response.ok || auth?.userId == null) return;
    return quietly("A sign-out", () =>
      accountActivity.signedOut({
        userId: auth.userId,
        sessionId: auth.sessionId,
        workspaceId: auth.workspaceId,
        byStaff: auth.impersonatedBy != null,
      }),
    );
  },
  "/organization/set-active": ({ body, response, headers }) => {
    const workspaceId = body["organizationId"];
    if (response.ok && typeof workspaceId === "string")
      return recordCompanyOpened(headers, workspaceId);
  },
  "/change-password": ({ auth, response }) => {
    if (!response.ok || auth?.userId == null) return;
    return quietly("A password change", async () =>
      accountActivity.passwordChanged({
        userId: auth.userId,
        sessionId: auth.sessionId,
        replacedBy: await sessionIdOf((await jsonOf(response))["token"]),
      }),
    );
  },
  "/email-otp/reset-password": ({ body, response }) => {
    const name = signInName(body);
    if (response.ok && name != null)
      return quietly("A password reset", () =>
        accountActivity.passwordReset(name),
      );
  },
};

/** What Better Auth answers to a wrong password. */
const WRONG_PASSWORD: number = StatusCodes.UNAUTHORIZED;

function failedSignIn({ body, response, headers }: Finished) {
  const name = signInName(body);
  if (response.status !== WRONG_PASSWORD || name == null) return;
  const userAgent = headers.get("user-agent");
  return afterResponse(() =>
    quietly("A failed sign-in", () =>
      accountActivity.signInFailed(name, userAgent),
    ),
  );
}

/**
 * Better Auth's answer to `request`, with what it did recorded. `path` is
 * the route under `/api/auth`; `auth` is the session a sign-out ended.
 */
export async function withAccountActivity(
  request: Request,
  path: string,
  handle: (request: Request) => Promise<Response>,
): Promise<{ response: Response; auth: CompanyAuthState | null }> {
  const record = RECORDED[path];
  if (record == null) return { response: await handle(request), auth: null };
  const { headers } = request;
  const [body, auth] = await Promise.all([
    jsonOf(request),
    NEEDS_SESSION.includes(path) ? getCompanyAuthFromHeaders(headers) : null,
  ]);
  const response = await handle(request);
  await record({ body, auth, response, headers });
  return { response, auth };
}
