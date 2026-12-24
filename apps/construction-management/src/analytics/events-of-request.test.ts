import type { LogFields } from "@repo/logging";
import { describe, expect, it } from "vitest";

import { eventsOfRequest } from "./events-of-request";

const API = "/api/construction";

function line(
  route: string,
  statusCode: number,
  more: LogFields = {},
): LogFields {
  return {
    logLine: "HttpRequest",
    method: "POST",
    route: `${API}${route}`,
    statusCode,
    callerUserId: "user-1",
    callerWorkspaceId: "company-1",
    callerRole: "member",
    ...more,
  };
}

const COMPANY = { id: "company-1", role: "member" };

describe("eventsOfRequest", () => {
  it("counts a write that worked, with who did it and nothing else", () => {
    expect(
      eventsOfRequest(
        line("/tracking/tasks", 201, { taskId: "task-1", durationMs: 12 }),
      ),
    ).toEqual([
      {
        name: "task_created",
        userId: "user-1",
        company: COMPANY,
        properties: {},
      },
    ]);
  });

  it.each([
    ["was refused", line("/tracking/tasks", 409)],
    ["failed", line("/tracking/tasks", 500)],
    ["repeated one already saved", line("/labour/attendance/check-ins", 200)],
    ["only previewed", line("/labour/employees/import", 200)],
    ["read", line("/tracking/tasks", 200, { method: "GET" })],
    ["is on no list", line("/tracking/tasks/[id]/update", 200)],
    [
      "came from White Board staff",
      line("/tracking/tasks", 201, { callerImpersonated: true }),
    ],
    [
      "came from a User who opted out",
      line("/tracking/tasks", 201, { callerUsageDataOff: true }),
    ],
    [
      "had no caller",
      { method: "POST", route: `${API}/tracking/tasks`, statusCode: 201 },
    ],
  ])("counts nothing when the request %s", (_why, fields) => {
    expect(eventsOfRequest(fields)).toEqual([]);
  });

  it("tells a check in from a check out", () => {
    const names = (checkAction: string) =>
      eventsOfRequest(
        line("/labour/attendance/check-ins", 201, { checkAction }),
      ).map((event) => event.name);
    expect(names("check_in")).toEqual(["check_in_recorded"]);
    expect(names("check_out")).toEqual([]);
  });

  it("names the document and the decision of an approval", () => {
    const decided = (route: string, status: number, more?: LogFields) =>
      eventsOfRequest(line(route, status, more)).map(
        (event) => event.properties,
      );
    expect(decided("/procurement/purchase-orders/[id]/approve", 200)).toEqual([
      { document: "purchase_order", decision: "approved", bulk: false },
    ]);
    expect(decided("/hrms/leaves/[id]/reject-cancellation", 204)).toEqual([
      { document: "leave_cancellation", decision: "rejected", bulk: false },
    ]);
    expect(
      decided("/finance/transactions/bulk", 200, {
        approved: false,
        transactionCount: 2,
        transferCount: 0,
      }),
    ).toEqual([{ document: "transaction", decision: "rejected", bulk: true }]);
  });

  it.each([
    ["transaction", 2, 0],
    // As when one is decided by itself.
    ["account_transfer", 0, 2],
    ["mixed", 1, 1],
  ])(
    "calls a bulk decision %s for %i transactions and %i transfers",
    (document, transactionCount, transferCount) => {
      const [event] = eventsOfRequest(
        line("/finance/transactions/bulk", 200, {
          approved: true,
          transactionCount,
          transferCount,
        }),
      );
      expect(event?.properties).toEqual({
        document,
        decision: "approved",
        bulk: true,
      });
    },
  );

  it("does not count a bulk decision that found nothing left to decide", () => {
    const bulk = (decidedCount: number) =>
      eventsOfRequest(
        line("/tracking/inspections/bulk-approve", 200, { decidedCount }),
      );
    expect(bulk(0)).toEqual([]);
    expect(bulk(3)).toHaveLength(1);
  });

  it("counts a refusal only when the plan is the reason", () => {
    const refused = (failureCode: string) =>
      eventsOfRequest(line("/projects/projects", 409, { failureCode }));
    expect(refused("PLAN_LIMIT_EXCEEDED")).toEqual([
      {
        name: "plan_limit_hit",
        userId: "user-1",
        company: COMPANY,
        properties: { reason: "limit" },
      },
    ]);
    expect(refused("PLAN_EXPIRED")[0]?.properties).toEqual({
      reason: "expired",
    });
    expect(refused("PROJECT_NAME_TAKEN")).toEqual([]);
  });

  it("puts a new Company and a joined one under that Company", () => {
    const noCompanyYet = {
      callerWorkspaceId: "another-company",
      joinedWorkspaceId: "company-2",
    };
    expect(
      eventsOfRequest(line("/organization/companies", 201, noCompanyYet)),
    ).toMatchObject([
      { name: "company_created", company: { id: "company-2", role: "owner" } },
    ]);
    expect(
      eventsOfRequest(
        line("/organization/join-requests/[id]/accept", 200, noCompanyYet),
      ),
    ).toMatchObject([
      {
        name: "join_request_accepted",
        company: { id: "company-2", role: "member" },
      },
    ]);
  });

  it("counts a sign up with no Company and no role", () => {
    expect(
      eventsOfRequest({
        method: "POST",
        route: "/api/auth/[...all]",
        statusCode: 200,
        signedUpUserId: "user-2",
      }),
    ).toEqual([
      {
        name: "user_signed_up",
        userId: "user-2",
        company: null,
        properties: {},
      },
    ]);
  });

  it("counts a payment for the User who placed the order, whoever confirms it", () => {
    const webhook = {
      method: "POST",
      route: "/api/webhooks/razorpay",
      statusCode: 200,
      paidOrderId: "order-1",
      paidOrderBy: "user-3",
      paidOrderWorkspaceId: "company-3",
    };
    expect(eventsOfRequest({ ...webhook, paidOrderNotCounted: false })).toEqual(
      [
        {
          name: "subscription_paid",
          userId: "user-3",
          company: { id: "company-3", role: "owner" },
          properties: {},
        },
      ],
    );
    expect(eventsOfRequest({ ...webhook, paidOrderNotCounted: true })).toEqual(
      [],
    );
  });
});
