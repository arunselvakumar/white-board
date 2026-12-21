import { prisma } from "@repo/construction-db";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it, vi } from "vitest";

import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import type { Flag } from "@/src/shared-kernel/access";
import { actAs, addMember, newCompany } from "@/test/companies";
import { salesLists, salesProject } from "@/test/sales";
import { sharedAssign } from "@/test/site-work";

import { POST as convert } from "./[id]/convert/route";
import { POST as lose } from "./[id]/lose/route";
import { POST as reopen } from "./[id]/reopen/route";
import { GET as getOne } from "./[id]/route";
import { POST as update } from "./[id]/update/route";
import { POST as create } from "./route";

vi.mock(import("@repo/auth/construction/server"), async (importOriginal) => ({
  ...(await importOriginal()),
  getCompanyAuthFromHeaders: vi.fn(),
}));

const BASE = "http://localhost/api/construction/sales/inquiries";

type Named = { id: string; name: string | null } | null;
type Inquiry = {
  id: string;
  name: string;
  status: string;
  funnelStage: Named;
  lostReason: Named;
  lostRemarks: string | null;
  closedAt: string | null;
  updatedAt: string;
  actions: Record<string, boolean>;
  history: {
    type: string;
    details: Record<string, unknown> | null;
    names: Record<string, string | null>;
  }[];
};
type ErrorBody = { code: string; details?: Record<string, unknown> };

const params = (id: string) => ({ params: Promise.resolve({ id }) });

function post(path: string, body: unknown = {}): Request {
  return new Request(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function setup() {
  const company = await newCompany();
  const ws = company.workspaceId;
  const by = company.ownerId;
  const owner = { userId: by, workspaceId: ws, role: "owner" as const };
  const projectId = await salesProject(ws, by);
  const lists = await salesLists(projectId);
  actAs(owner);
  return { ws, by, owner, projectId, lists };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

async function added(ctx: Ctx, patch: Record<string, unknown> = {}) {
  const response = await create(
    post("", {
      projectId: ctx.projectId,
      name: "Lakshmi Narayanan",
      mobile: "9845012345",
      email: "lakshmi@example.com",
      address: "12, Gandhi Road",
      funnelStageId: ctx.lists.stageId["Negotiation"],
      allowDuplicate: true,
      ...patch,
    }),
  );
  expect(response.status).toBe(StatusCodes.CREATED);
  return json<Inquiry>(response);
}

async function member(ctx: Ctx, flags: Record<string, Flag[]>) {
  const made = await addMember(ctx.ws, ctx.by, flags);
  await sharedAssign(made.memberId, ctx.projectId);
  return {
    memberId: made.memberId,
    actor: {
      userId: made.userId,
      workspaceId: ctx.ws,
      role: "member" as const,
    },
  };
}

const read = async (id: string) =>
  json<Inquiry>(await getOne(new Request(`${BASE}/${id}`), params(id)));

const converting = (inquiry: Inquiry, patch: Record<string, unknown> = {}) =>
  convert(
    post(`/${inquiry.id}/convert`, {
      expectedUpdatedAt: inquiry.updatedAt,
      ...patch,
    }),
    params(inquiry.id),
  );

describe("Close as Converted (CM-1007, ADR CM-0061)", () => {
  it("closes an Open inquiry as Converted with its history and audit", async () => {
    const ctx = await setup();
    const inquiry = await added(ctx);
    const response = await converting(inquiry);
    expect(response.status).toBe(StatusCodes.OK);
    const closed = await json<Inquiry>(response);
    expect(closed).toMatchObject({
      status: "converted",
      funnelStage: { name: "Negotiation" },
      actions: { reopen: true, close: false, convert: false, followUp: false },
    });
    expect(closed.closedAt).not.toBeNull();
    expect(closed.history.at(-1)).toMatchObject({ type: "converted" });
    const audit = await prisma.constructionOrganizationAuditEvent.findFirst({
      where: { entityId: inquiry.id, action: "inquiry.converted" },
    });
    expect(audit).not.toBeNull();
    const twice = await converting(closed);
    expect((await json<ErrorBody>(twice)).code).toBe("INQUIRY_NOT_OPEN");
  });

  it("needs Inquiry Update and refuses a stale save", async () => {
    const ctx = await setup();
    const inquiry = await added(ctx);
    const reader = await member(ctx, {
      "sales.inquiries": ["read", "view_all"],
    });
    actAs(reader.actor);
    expect((await read(inquiry.id)).actions).toMatchObject({ convert: false });
    expect((await converting(inquiry)).status).toBe(StatusCodes.FORBIDDEN);
    const seller = await member(ctx, {
      "sales.inquiries": ["read", "update", "view_all"],
    });
    actAs(seller.actor);
    expect((await read(inquiry.id)).actions).toMatchObject({
      convert: true,
      close: true,
    });
    const stale = await converting(inquiry, {
      expectedUpdatedAt: new Date(0).toISOString(),
    });
    expect((await json<ErrorBody>(stale)).code).toBe("INQUIRY_CHANGED");
    expect((await converting(inquiry)).status).toBe(StatusCodes.OK);
  });
});

describe("Close as Lost and Reopen (CM-1007)", () => {
  it("closes as Lost with a live reason, then reopens at the stage it had", async () => {
    const ctx = await setup();
    const inquiry = await added(ctx);
    const budget = ctx.lists.reasonId["Budget"] ?? "";
    const otherProject = await salesProject(ctx.ws, ctx.by);
    const other = await salesLists(otherProject);
    const wrong = await lose(
      post(`/${inquiry.id}/lose`, {
        lostReasonId: other.reasonId["Budget"],
        expectedUpdatedAt: inquiry.updatedAt,
      }),
      params(inquiry.id),
    );
    expect((await json<ErrorBody>(wrong)).code).toBe("LOST_REASON_NOT_FOUND");
    const location = ctx.lists.reasonId["Location"] ?? "";
    await prisma.constructionSalesLostReason.update({
      where: { id: location },
      data: { isActive: false },
    });
    const disabled = await lose(
      post(`/${inquiry.id}/lose`, {
        lostReasonId: location,
        expectedUpdatedAt: inquiry.updatedAt,
      }),
      params(inquiry.id),
    );
    expect((await json<ErrorBody>(disabled)).code).toBe("LOST_REASON_DISABLED");
    const lost = await json<Inquiry>(
      await lose(
        post(`/${inquiry.id}/lose`, {
          lostReasonId: budget,
          remarks: " Wants under 40 lakhs ",
          expectedUpdatedAt: inquiry.updatedAt,
        }),
        params(inquiry.id),
      ),
    );
    expect(lost).toMatchObject({
      status: "lost",
      lostReason: { id: budget, name: "Budget" },
      lostRemarks: "Wants under 40 lakhs",
    });
    expect(lost.history.at(-1)).toMatchObject({
      type: "lost",
      names: { lostReasonId: "Budget" },
    });
    const twice = await lose(
      post(`/${inquiry.id}/lose`, {
        lostReasonId: budget,
        expectedUpdatedAt: lost.updatedAt,
      }),
      params(inquiry.id),
    );
    expect((await json<ErrorBody>(twice)).code).toBe("INQUIRY_NOT_OPEN");
    // Its stage was deleted while it was closed: it reopens at the first.
    await prisma.constructionSalesFunnelStage.update({
      where: { id: ctx.lists.stageId["Negotiation"] ?? "" },
      data: { deletedAt: new Date() },
    });
    const reopened = await json<Inquiry>(
      await reopen(
        post(`/${inquiry.id}/reopen`, { expectedUpdatedAt: lost.updatedAt }),
        params(inquiry.id),
      ),
    );
    expect(reopened).toMatchObject({
      status: "open",
      lostReason: null,
      lostRemarks: null,
      closedAt: null,
      funnelStage: { name: "New" },
    });
    expect(reopened.history.at(-1)).toMatchObject({
      type: "reopened",
      details: { from: "lost" },
    });
    const open = await reopen(
      post(`/${inquiry.id}/reopen`, { expectedUpdatedAt: reopened.updatedAt }),
      params(inquiry.id),
    );
    expect((await json<ErrorBody>(open)).code).toBe("INQUIRY_NOT_CLOSED");
  });

  it("reopens a Converted inquiry at the stage it had", async () => {
    const ctx = await setup();
    const inquiry = await added(ctx);
    const converted = await json<Inquiry>(await converting(inquiry));
    const reopened = await json<Inquiry>(
      await reopen(
        post(`/${inquiry.id}/reopen`, {
          expectedUpdatedAt: converted.updatedAt,
        }),
        params(inquiry.id),
      ),
    );
    expect(reopened).toMatchObject({
      status: "open",
      closedAt: null,
      funnelStage: { name: "Negotiation" },
    });
    expect(reopened.history.at(-1)).toMatchObject({
      type: "reopened",
      details: { from: "converted" },
    });
  });

  it("scopes by View all and needs Update", async () => {
    const ctx = await setup();
    const inquiry = await added(ctx, {
      assigneeMemberId: null,
      leadOwnerMemberId: null,
    });
    const seller = await member(ctx, { "sales.inquiries": ["read", "update"] });
    actAs(seller.actor);
    const hidden = await lose(
      post(`/${inquiry.id}/lose`, {
        lostReasonId: ctx.lists.reasonId["Budget"],
        expectedUpdatedAt: inquiry.updatedAt,
      }),
      params(inquiry.id),
    );
    expect(hidden.status).toBe(StatusCodes.NOT_FOUND);
    const reader = await member(ctx, {
      "sales.inquiries": ["read", "view_all"],
    });
    actAs(reader.actor);
    const refused = await lose(
      post(`/${inquiry.id}/lose`, {
        lostReasonId: ctx.lists.reasonId["Budget"],
        expectedUpdatedAt: inquiry.updatedAt,
      }),
      params(inquiry.id),
    );
    expect(refused.status).toBe(StatusCodes.FORBIDDEN);
    // An edit of a closed inquiry still works; its stage stays.
    actAs(ctx.owner);
    const lost = await json<Inquiry>(
      await lose(
        post(`/${inquiry.id}/lose`, {
          lostReasonId: ctx.lists.reasonId["Budget"],
          expectedUpdatedAt: inquiry.updatedAt,
        }),
        params(inquiry.id),
      ),
    );
    const edited = await update(
      post(`/${inquiry.id}/update`, {
        name: "Lakshmi N",
        expectedUpdatedAt: lost.updatedAt,
      }),
      params(inquiry.id),
    );
    expect(edited.status).toBe(StatusCodes.OK);
  });

  it("is on /api/docs", async () => {
    const doc = (await getOpenApi().json()) as {
      paths: Record<string, unknown>;
    };
    for (const action of ["convert", "lose", "reopen"])
      expect(doc.paths).toHaveProperty([
        `/api/construction/sales/inquiries/{id}/${action}`,
      ]);
    expect(doc.paths).toHaveProperty([
      "/api/construction/sales/inquiries/import",
    ]);
  });
});
