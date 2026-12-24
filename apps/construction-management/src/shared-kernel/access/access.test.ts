import { describe, expect, it } from "vitest";

import {
  FLAGS,
  MENUS,
  PermissionSet,
  additionalOf,
  can,
  cleanDepartments,
  departmentOfMenu,
  financialValue,
  fromMask,
  heldRoleIds,
  hrmsDefaultPermissions,
  ownEntriesOnly,
  ownScope,
  toMask,
  type MemberAccess,
} from "./index";

function member(
  permissions: PermissionSet,
  projectIds: string[] = [],
): MemberAccess {
  return {
    workspaceId: "company-1",
    userId: "user-2",
    role: "member",
    permissions,
    projectIds: new Set(projectIds),
  };
}

describe("flag bitmask", () => {
  it("round-trips every flag", () => {
    expect(fromMask(toMask(FLAGS))).toEqual([...FLAGS]);
    expect(toMask(["create", "read"])).toBe(0b11);
    expect(fromMask(0)).toEqual([]);
  });
});

describe("the menu catalogue", () => {
  it("has the specified cell counts per category (export/import excluded)", () => {
    const visible = [
      "create",
      "read",
      "update",
      "delete",
      "approve",
      "reject",
      "print",
      "report",
      "view_all",
      "notification",
      "transfer",
      "financial",
    ] as const;
    const counts: Record<string, number> = {};
    for (const menu of MENUS) {
      counts[menu.category] =
        (counts[menu.category] ?? 0) +
        fromMask(menu.supported).filter((flag) =>
          (visible as readonly string[]).includes(flag),
        ).length;
    }
    expect(counts).toEqual({
      // M6 (ADR CM-0016): Reject on two menus, Site Diary (5), Hindrance
      // Register (6); − Booking Details (7) and Create Wing (4) (ADR CM-0061);
      // Feed (1) (ADR CM-0080).
      project_management: 117,
      // Dashboard (2), Visits (6), Follow-ups (6), Companies (6), Team (2)
      // (ADR CM-0040 §2).
      marketing: 22,
      // M7 (ADR CM-0017 §10): Other Expenses (8).
      payment_accounting: 38,
      materials: 46,
      // 92 legacy cells + Terms & Conditions CRUD (ADR CM-0015 §13) + Tags
      // CRUD (ADR CM-0019 §1) + Role Management CRUD (ADR CM-0030) + Staff
      // Financial (ADR CM-0032) − Designations CRUD (ADR CM-0033) − the 23
      // cells of Human Resources (ADR CM-0034) + Labour Categories CRUD back
      // from Human Resources (ADR CM-0035) − Departments CRUD (ADR CM-0048)
      // − Master Records (1), which nothing read (ADR CM-0059) − Amenities
      // and Common Development CRUD (ADR CM-0061).
      master_records: 69,
      central_store: 20,
      // Staff (5), Role Management (4), Employees (5) and Vendors (5), out of
      // Master records (ADR CM-0034, CM-0035, CM-0055).
      human_resources: 19,
      hrms: 57,
      // Central Reports (1) + Departments CRUD (ADR CM-0049).
      others: 5,
    });
  });

  // The keys stay so no Role changes; the labels name the record (ADR CM-0055 §5).
  it("labels the Labour keys Employees", () => {
    const label = (key: string) =>
      MENUS.find((menu) => menu.key === key)?.label;
    expect(label("masters.labours")).toBe("Employees and Grades");
    expect(label("labour.labour")).toBe("Employees");
  });

  it("lists the Feed first, then Project and its Locations", () => {
    expect(MENUS.slice(0, 3).map(({ key, label }) => [key, label])).toEqual([
      ["reporting.feed", "Feed"],
      ["projects.project", "Project"],
      ["projects.locations", "Locations"],
    ]);
  });

  it("has unique keys", () => {
    expect(new Set(MENUS.map((menu) => menu.key)).size).toBe(MENUS.length);
  });
});

describe("PermissionSet", () => {
  it("drops cells a menu does not support", () => {
    const set = PermissionSet.fromGrants({
      "projects.gallery": ["read", "delete"],
      "nope.menu": ["read"],
    });
    expect(set.toGrants()).toEqual({ "projects.gallery": ["read"] });
  });
});

describe("departments (ADR CM-0072)", () => {
  it("puts every Human Resources and Marketing menu behind its department, and no other", () => {
    for (const menu of MENUS)
      expect(departmentOfMenu(menu.key), menu.key).toBe(
        menu.category === "marketing"
          ? "marketing"
          : menu.category === "human_resources" || menu.category === "hrms"
            ? "human_resources"
            : null,
      );
    // Attendance inside a Project, and the list of departments itself.
    expect(departmentOfMenu("labour.attendance")).toBeNull();
    expect(departmentOfMenu("organization.departments")).toBeNull();
  });

  it("drops only the switched-off department's cells", () => {
    const set = PermissionSet.fromGrants({
      "masters.labours": ["read"],
      "hrms.attendance": ["read"],
      "marketing.visits": ["read"],
      "labour.attendance": ["read"],
    });
    expect(set.without(["human_resources"]).toGrants()).toEqual({
      "marketing.visits": ["read"],
      "labour.attendance": ["read"],
    });
    expect(set.without([])).toBe(set);
  });

  it("keeps known departments once, in order", () => {
    expect(cleanDepartments(["marketing", "nope", "marketing"])).toEqual([
      "marketing",
    ]);
  });
});

describe("can()", () => {
  it("lets the Owner do anything", () => {
    expect(
      can(
        { ...member(PermissionSet.empty()), role: "owner" },
        "finance.petty_cash",
        "approve",
      ),
    ).toBe(true);
  });

  it("follows the Member's matrix", () => {
    const access = member(
      PermissionSet.fromGrants({
        "procurement.purchase_requests": ["create", "read"],
      }),
    );
    expect(can(access, "procurement.purchase_requests", "create")).toBe(true);
    expect(can(access, "procurement.purchase_requests", "approve")).toBe(false);
    expect(can(access, "procurement.purchase_orders", "read")).toBe(false);
  });

  it("needs the Project assignment for a project-level menu", () => {
    const access = member(
      PermissionSet.fromGrants({ "site_work.daily_worksheet": ["create"] }),
      ["project-a"],
    );
    expect(
      can(access, "site_work.daily_worksheet", "create", {
        projectId: "project-a",
      }),
    ).toBe(true);
    expect(
      can(access, "site_work.daily_worksheet", "create", {
        projectId: "project-b",
      }),
    ).toBe(false);
    // Company-level menus ignore the project.
    const hr = member(hrmsDefaultPermissions());
    expect(can(hr, "hrms.leaves", "create", { projectId: "project-b" })).toBe(
      true,
    );
  });
});

describe("View All and Financial", () => {
  it("filters lists to own entries without View All", () => {
    const without = member(
      PermissionSet.fromGrants({ "tracking.tasks": ["read"] }),
    );
    const withAll = member(
      PermissionSet.fromGrants({ "tracking.tasks": ["read", "view_all"] }),
    );
    expect(ownEntriesOnly(without, "tracking.tasks")).toEqual({
      createdBy: "user-2",
    });
    expect(ownEntriesOnly(withAll, "tracking.tasks")).toBeNull();
  });

  it("scopes to what the member created or is assigned without View All (ADR CM-0040 §5)", () => {
    const without = {
      ...member(PermissionSet.fromGrants({ "marketing.visits": ["read"] })),
      memberId: "member-2",
    };
    const withAll = member(
      PermissionSet.fromGrants({ "marketing.visits": ["read", "view_all"] }),
    );
    expect(ownScope(without, "marketing.visits")).toEqual({
      userId: "user-2",
      memberId: "member-2",
    });
    expect(ownScope(withAll, "marketing.visits")).toBeNull();
    // Access built by hand has no member id: only what they created.
    expect(
      ownScope(
        member(PermissionSet.fromGrants({ "marketing.visits": ["read"] })),
        "marketing.visits",
      ),
    ).toEqual({ userId: "user-2", memberId: null });
    expect(
      ownScope({ ...without, role: "owner" }, "marketing.visits"),
    ).toBeNull();
  });

  it("nulls amounts without Financial", () => {
    const without = member(
      PermissionSet.fromGrants({ "tracking.tasks": ["read"] }),
    );
    const withFinancial = member(
      PermissionSet.fromGrants({ "tracking.tasks": ["read", "financial"] }),
    );
    expect(financialValue(without, "tracking.tasks", 125000)).toBeNull();
    expect(financialValue(withFinancial, "tracking.tasks", 125000)).toBe(
      125000,
    );
  });
});

describe("Several Roles (ADR CM-0070)", () => {
  it("allows every cell any of them grants, and no other", () => {
    const union = PermissionSet.union([
      PermissionSet.fromGrants({
        "tracking.tasks": ["read"],
        "hrms.leaves": ["read", "notification"],
      }),
      PermissionSet.empty(),
      PermissionSet.fromGrants({ "hrms.leaves": ["create", "read"] }),
    ]);
    expect(union.toGrants()).toEqual({
      "tracking.tasks": ["read"],
      "hrms.leaves": ["create", "read", "notification"],
    });
    expect(PermissionSet.union([]).size).toBe(0);
  });

  it("lists the main Role first and each once, and none without a main Role", () => {
    expect(
      heldRoleIds({ roleId: "a", additionalRoleIds: ["b", "a", "b", "c"] }),
    ).toEqual(["a", "b", "c"]);
    expect(heldRoleIds({ roleId: null, additionalRoleIds: ["b"] })).toEqual([]);
    expect(additionalOf("a", ["b", "a"])).toEqual(["b"]);
  });
});

describe("HRMS default set", () => {
  it("matches ADR CM-0002", () => {
    expect(hrmsDefaultPermissions().toGrants()).toEqual({
      "hrms.hrms": ["read"],
      "hrms.holidays": ["read"],
      "hrms.attendance": ["create", "read", "notification"],
      "hrms.leaves": ["create", "read", "notification"],
      "hrms.salaries": ["read"],
    });
  });
});
