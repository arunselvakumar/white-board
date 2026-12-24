import {
  accounts,
  getCompanyAuthFromHeaders,
} from "@repo/auth/construction/server";
import { prisma } from "@repo/construction-db";
import { withLogLine, type LogRecord } from "@repo/logging";
import { registerLogging } from "@repo/logging/next";
import { StatusCodes } from "http-status-codes";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { POST as decideInBulk } from "@/app/api/construction/finance/transactions/bulk/route";
import { POST as createTransfer } from "@/app/api/construction/finance/transfers/route";
import { POST as createCompany } from "@/app/api/construction/organization/companies/route";
import {
  GET as getUsageData,
  POST as setUsageData,
} from "@/app/api/construction/organization/me/usage-data/route";
import {
  analyticsDeletionHandlers,
  queueCompanyAnalyticsDeletion,
  queueUserAnalyticsDeletion,
} from "@/src/analytics/deletion-jobs";
import type { AnalyticsEvent } from "@/src/analytics/events";
import { eventsOfRequest } from "@/src/analytics/events-of-request";
import { createSubscriptionHandlers } from "@/src/organization/infrastructure/create-subscription-handlers";
import { FakePaymentGateway } from "@/src/organization/infrastructure/fake-payment-gateway";
import { todayIn } from "@/src/shared-kernel/calendar-date";
import {
  addProject,
  givePlan,
  jsonRequest,
  ownerWithCompany,
} from "@/test/companies";
import { seededAccounts } from "@/test/finance";
import {
  newEmail,
  postAuth,
  signInByEmail,
  TEST_ORIGIN,
  TEST_PASSWORD,
} from "@/test/sessions";

import { pageViewSettings } from "./page-views";
import { drainQueue } from "./queue";

const ORG = `${TEST_ORIGIN}/api/construction/organization`;
const records: LogRecord[] = [];

beforeAll(() => {
  registerLogging({
    service: "test",
    sink: (record) => {
      records.push(record);
    },
  });
});
beforeEach(() => {
  records.length = 0;
  vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
  vi.stubEnv("POSTHOG_PROJECT_ID", "42");
  vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** What a `POST` counts as, off the log line the real route wrote. */
async function eventsFrom(
  route: string,
  post: () => Promise<Response>,
): Promise<AnalyticsEvent[]> {
  await withLogLine("HttpRequest", async (line) => {
    const response = await post();
    line
      .setId("method", "POST")
      .setId("route", route)
      .set("statusCode", response.status);
  });
  const line = records
    .filter((record) => record.fields["logLine"] === "HttpRequest")
    .at(-1);
  return eventsOfRequest(line?.fields ?? {});
}

const newCompany = (cookie: string) =>
  eventsFrom("/api/construction/organization/companies", () =>
    createCompany(
      jsonRequest(`${ORG}/companies`, cookie, {
        name: "Velan Builders",
        country: "IN",
      }),
    ),
  );

function share(cookie: string, body: unknown): Promise<Response> {
  return setUsageData(jsonRequest(`${ORG}/me/usage-data`, cookie, body));
}

/** What an open page asks before each page view. */
async function mayStillSend(cookie: string): Promise<unknown> {
  const response = await getUsageData(
    jsonRequest(`${ORG}/me/usage-data`, cookie),
  );
  return response.ok ? response.json() : response.status;
}

function authOf(cookie: string) {
  return getCompanyAuthFromHeaders(new Headers({ cookie }));
}

describe("product analytics (ADR CM-0081)", () => {
  it("counts a new User once, and never a sign in", async () => {
    const email = newEmail();
    const signUp = await eventsFrom("/api/auth/[...all]", () =>
      postAuth("/sign-up/email", {
        email,
        password: TEST_PASSWORD,
        name: "Arun Selva Kumar",
      }),
    );
    const user = await prisma.identityUser.findUniqueOrThrow({
      where: { email },
    });
    expect(signUp).toEqual([
      {
        name: "user_signed_up",
        userId: user.id,
        company: null,
        properties: {},
      },
    ]);

    const known = await signInByEmail();
    const signIn = await eventsFrom("/api/auth/[...all]", () =>
      authPost(
        jsonRequest(`${TEST_ORIGIN}/api/auth/sign-in/email`, "", {
          email: known.email,
          password: TEST_PASSWORD,
        }),
      ),
    );
    expect(signIn).toEqual([]);
  });

  it("puts a new Company under itself, not the Company the User came from", async () => {
    const owner = await ownerWithCompany();
    const [event] = await newCompany(owner.cookie);
    expect(event).toMatchObject({
      name: "company_created",
      userId: owner.userId,
      company: { role: "owner" },
    });
    expect(event?.company?.id).not.toBe(owner.workspaceId);
    await expect(
      prisma.identityWorkspace.count({ where: { id: event?.company?.id } }),
    ).resolves.toBe(1);
  });

  it("calls account transfers the same decided together as one by one", async () => {
    const owner = await ownerWithCompany();
    await givePlan(owner.workspaceId);
    const projectId = await addProject(owner.workspaceId, owner.userId);
    const { cashId, bankId } = await seededAccounts(owner.workspaceId);
    const finance = `${TEST_ORIGIN}/api/construction/finance`;
    const made = await createTransfer(
      jsonRequest(`${finance}/transfers`, owner.cookie, {
        projectId,
        transferDate: todayIn("Asia/Kolkata"),
        fromAccountId: cashId,
        toAccountId: bankId,
        mode: "cash",
        amount: 50_00,
      }),
    );
    const { id } = (await made.json()) as { id: string };
    const [event] = await eventsFrom(
      "/api/construction/finance/transactions/bulk",
      () =>
        decideInBulk(
          jsonRequest(`${finance}/transactions/bulk`, owner.cookie, {
            approve: true,
            items: [{ type: "transfer", id }],
          }),
        ),
    );
    expect(event).toMatchObject({
      name: "approval_decided",
      properties: {
        document: "account_transfer",
        decision: "approved",
        bulk: true,
      },
    });
  });

  it("stops for a User who turns Share usage data off, until they turn it on", async () => {
    const owner = await ownerWithCompany();
    expect((await authOf(owner.cookie)).user?.shareUsageData).toBe(true);

    const off = await share(owner.cookie, { share: false });
    expect(off.status).toBe(StatusCodes.NO_CONTENT);
    expect(await newCompany(owner.cookie)).toEqual([]);
    expect(await pageViewSettings(await authOf(owner.cookie))).toBeNull();

    await share(owner.cookie, { share: true });
    expect(await newCompany(owner.cookie)).toHaveLength(1);
    expect(await pageViewSettings(await authOf(owner.cookie))).not.toBeNull();
  });

  it("tells a page that is already open when to stop", async () => {
    const owner = await ownerWithCompany();
    const allowed = (sendPageViews: boolean) => ({ sendPageViews });
    expect(await mayStillSend(owner.cookie)).toEqual(allowed(true));

    // As on another device.
    await share(owner.cookie, { share: false });
    expect(await mayStillSend(owner.cookie)).toEqual(allowed(false));
    await share(owner.cookie, { share: true });

    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "");
    expect(await mayStillSend(owner.cookie)).toEqual(allowed(false));
    expect(await mayStillSend("")).toBe(StatusCodes.UNAUTHORIZED);
  });

  it("changes only a signed-in User's own choice", async () => {
    const signedOut = await share("", { share: false });
    expect(signedOut.status).toBe(StatusCodes.UNAUTHORIZED);
    const { cookie } = await signInByEmail();
    const unclear = await share(cookie, { share: "no" });
    expect(unclear.status).toBe(StatusCodes.BAD_REQUEST);
  });

  it("describes the Company on a page view in bands", async () => {
    const owner = await ownerWithCompany();
    await givePlan(owner.workspaceId);
    await addProject(owner.workspaceId, owner.userId);
    await addProject(owner.workspaceId, owner.userId);
    const auth = await authOf(owner.cookie);
    expect(await pageViewSettings(auth)).toEqual({
      token: "phc_test",
      userId: owner.userId,
      facts: {
        company_id: owner.workspaceId,
        role: "owner",
        release: "local",
        plan: "basic",
        company_created_month: expect.stringMatching(/^\d{4}-\d{2}$/) as string,
        company_employees: "1-10",
        company_projects: "2-5",
      },
    });

    if (!auth.isAuthenticated) throw new Error("Not signed in.");
    await expect(
      pageViewSettings({ ...auth, impersonatedBy: "staff@white-board.io" }),
    ).resolves.toBeNull();
    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "");
    await expect(pageViewSettings(auth)).resolves.toBeNull();
  });
});

describe("a paid subscription", () => {
  /** What the confirmation of a new order counts as; twice is a replay. */
  async function paid(options: {
    byStaff: boolean;
    share: boolean;
    /** Deletes their account before the payment is confirmed. */
    erased?: boolean;
  }) {
    const owner = await ownerWithCompany();
    if (!options.share) await share(owner.cookie, { share: false });
    const gateway = new FakePaymentGateway();
    const handlers = createSubscriptionHandlers({ gateway });
    const { order } = await handlers.checkout({
      workspaceId: owner.workspaceId,
      by: owner.userId,
      byStaff: options.byStaff,
      choice: { kind: "new", planCode: "basic", months: 6 },
      billing: {
        name: "Anugraha Engineers",
        address: "Plot 4, Vadasery, Nagercoil",
        stateCode: "33",
      },
    });
    if (options.erased === true) await accounts.erase(owner.userId);
    // As the webhook does it: no caller on the line.
    const confirm = () =>
      eventsFrom("/api/webhooks/razorpay", async () => {
        await handlers.verify({
          workspaceId: owner.workspaceId,
          gatewayOrderId: order.gatewayOrderId,
          gatewayPaymentId: "pay_a",
          signature: gateway.sign(order.gatewayOrderId, "pay_a"),
        });
        return new Response(null, { status: StatusCodes.OK });
      });
    return { owner, first: await confirm(), again: await confirm() };
  }

  it("counts once, for the User who placed the order", async () => {
    const { owner, first, again } = await paid({ byStaff: false, share: true });
    expect(first).toEqual([
      {
        name: "subscription_paid",
        userId: owner.userId,
        company: { id: owner.workspaceId, role: "owner" },
        properties: {},
      },
    ]);
    expect(again).toEqual([]);
  });

  it("does not count when White Board staff placed it, or the User opted out or is gone", async () => {
    const [staff, optedOut, gone] = await Promise.all([
      paid({ byStaff: true, share: true }),
      paid({ byStaff: false, share: false }),
      paid({ byStaff: false, share: true, erased: true }),
    ]);
    expect(staff.first).toEqual([]);
    expect(optedOut.first).toEqual([]);
    expect(gone.first).toEqual([]);
  });
});

describe("deleting what PostHog holds", () => {
  const jobs = (dedupeKey: string) =>
    prisma.constructionOrganizationQueueJob.findMany({
      where: { dedupeKey },
      orderBy: { createdAt: "asc" },
    });

  /** Runs the job now: it waits an hour for the last events to arrive. */
  async function runNow(id: string) {
    await prisma.constructionOrganizationQueueJob.update({
      where: { id },
      data: { runAfter: new Date(Date.now() - 1000) },
    });
    return drainQueue({ ids: [id], handlers: analyticsDeletionHandlers() });
  }

  it("waits, then deletes the User's person and events", async () => {
    const userId = crypto.randomUUID();
    await queueUserAnalyticsDeletion(prisma, userId);
    const [job] = await jobs(`analytics.delete_user:${userId}`);
    expect(job?.runAfter.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);

    const fetched = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ deletion_errors: [] }, { status: 202 })),
    );
    vi.stubGlobal("fetch", fetched);
    await expect(runNow(job?.id ?? "")).resolves.toEqual({ ran: 1, failed: 0 });
    expect(fetched).toHaveBeenCalledOnce();
    expect(fetched.mock.lastCall?.[1]?.body).toContain(userId);
  });

  it("starts over the next day when PostHog keeps refusing", async () => {
    const companyId = crypto.randomUUID();
    await queueCompanyAnalyticsDeletion(prisma, companyId);
    const key = `analytics.delete_company:${companyId}`;
    const [job] = await jobs(key);
    // The purge deletes the Company's own queue rows, so it is not one.
    expect(job?.workspaceId).toBeNull();
    await prisma.constructionOrganizationQueueJob.update({
      where: { id: job?.id },
      data: { attempts: (job?.maxAttempts ?? 1) - 1 },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("{}", { status: 409 }))),
    );
    await expect(runNow(job?.id ?? "")).resolves.toMatchObject({ failed: 1 });

    // The same row, so there is no moment without a job.
    const [tomorrow, another] = await jobs(key);
    expect(another).toBeUndefined();
    expect(tomorrow).toMatchObject({
      id: job?.id,
      status: "queued",
      attempts: 0,
      payload: job?.payload,
    });
    expect(tomorrow?.runAfter.getTime()).toBeGreaterThan(
      Date.now() + 23 * 3_600_000,
    );
  });

  it("queues nothing where PostHog was never set up", async () => {
    vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");
    const userId = crypto.randomUUID();
    await queueUserAnalyticsDeletion(prisma, userId);
    await expect(jobs(`analytics.delete_user:${userId}`)).resolves.toEqual([]);
  });
});
