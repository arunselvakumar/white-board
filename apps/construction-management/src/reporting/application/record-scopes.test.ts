import { describe, expect, it } from "vitest";

import {
  PermissionSet,
  type MemberAccess,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

import { canSeeKind, projectKinds, recordScopes } from "./record-scopes";

function member(permissions: PermissionGrants): MemberAccess {
  return {
    workspaceId: "w",
    userId: "priya",
    role: "member",
    permissions: PermissionSet.fromGrants(permissions),
    projectIds: new Set(["sky"]),
  };
}

const owner: MemberAccess = { ...member({}), role: "owner" };
const scopes = (
  access: MemberAccess,
  recordKinds: string[] | null,
  projectId: string | null = null,
) =>
  recordScopes(access, {
    recordKinds,
    visibleProjectIds: access.role === "owner" ? null : ["sky"],
    projectId,
  });

describe("recordScopes (ADR CM-0082 §3)", () => {
  it("shows the Owner every kind, even one nobody listed", () => {
    expect(scopes(owner, null)).toEqual([
      { recordKinds: null, projectIds: null, by: null },
    ]);
    expect(scopes(owner, null, "palm")).toEqual([
      { recordKinds: null, projectIds: ["palm"], by: null },
    ]);
    expect(canSeeKind(owner, "snag_photo")).toBe(true);
  });

  it("keeps a Member to their Projects, and to their own without View all", () => {
    const kinds = ["task", "supplier"];
    expect(
      scopes(
        member({ "tracking.tasks": ["read"], "masters.suppliers": ["read"] }),
        kinds,
      ),
    ).toEqual([
      { recordKinds: ["task"], projectIds: ["sky"], by: "priya" },
      { recordKinds: ["supplier"], projectIds: null, by: null },
    ]);
    expect(
      scopes(member({ "tracking.tasks": ["read", "view_all"] }), kinds),
    ).toEqual([{ recordKinds: ["task"], projectIds: ["sky"], by: null }]);
  });

  it("shows a Member nothing without View, or on another's Project", () => {
    expect(scopes(member({}), null)).toEqual([]);
    const access = member({ "tracking.tasks": ["read", "view_all"] });
    expect(scopes(access, ["task"], "palm")).toEqual([]);
    for (const kind of ["subscription", "company", "report_job", "snag_photo"])
      expect(canSeeKind(access, kind)).toBe(false);
  });
});

describe("projectKinds (ADR CM-0082 §2)", () => {
  it("leaves the Company's own records to the Feed", () => {
    expect(
      projectKinds([
        "project",
        "task",
        "purchase_order",
        "labour_attendance",
        "team_member",
        "employee",
        "supplier",
        "store",
        "account",
        "prospect_company",
      ]),
    ).toEqual(["project", "task", "purchase_order", "labour_attendance"]);
  });
});
