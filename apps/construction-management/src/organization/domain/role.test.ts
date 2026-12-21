import { describe, expect, it } from "vitest";

import { PermissionSet } from "@/src/shared-kernel/access";
import { DomainError } from "@/src/shared-kernel/domain-error";

import { Role, changedCells, copyName } from "./role";

const NOW = new Date("2026-10-24T00:00:00Z");

const attendance = PermissionSet.fromGrants({
  "labour.attendance": ["create", "read"],
});

function role(name = "Site Engineer", permissions = attendance) {
  return Role.create({
    id: "r1",
    workspaceId: "company-1",
    name,
    permissions,
    by: "user-1",
    now: NOW,
  });
}

describe("Role", () => {
  it("needs a name of at most 100 characters, tidied", () => {
    expect(() => role("   ")).toThrow(
      expect.objectContaining({ code: "ROLE_NAME_REQUIRED" }) as Error,
    );
    expect(() => role("x".repeat(101))).toThrow(
      expect.objectContaining({ code: "ROLE_NAME_TOO_LONG" }) as Error,
    );
    expect(role("x".repeat(100)).name).toHaveLength(100);
    expect(role("  Site   Engineer ").name).toBe("Site Engineer");
  });

  it("keeps an optional description of at most 300 characters", () => {
    const blank = Role.create({
      id: "r1",
      workspaceId: "company-1",
      name: "Store Keeper",
      description: "   ",
      permissions: PermissionSet.empty(),
      by: "user-1",
      now: NOW,
    });
    expect(blank.description).toBeNull();
    expect(() => {
      blank.update({
        name: "Store Keeper",
        description: "x".repeat(301),
        permissions: PermissionSet.empty(),
        by: "user-1",
        now: NOW,
      });
    }).toThrow(
      expect.objectContaining({ code: "ROLE_DESCRIPTION_TOO_LONG" }) as Error,
    );
  });

  it("drops cells a menu does not support", () => {
    const sanitized = role(
      "Viewer",
      PermissionSet.fromGrants({ "projects.project": ["read", "approve"] }),
    );
    expect(sanitized.permissions.toGrants()).toEqual({
      "projects.project": ["read"],
    });
  });

  it("replaces its whole matrix on update", () => {
    const item = role();
    const later = new Date("2026-10-25T00:00:00Z");
    item.update({
      name: "Senior Site Engineer",
      permissions: PermissionSet.fromGrants({ "tracking.tasks": ["read"] }),
      by: "user-2",
      now: later,
    });
    expect(item).toMatchObject({
      name: "Senior Site Engineer",
      updatedAt: later,
      updatedBy: "user-2",
    });
    expect(item.permissions.toGrants()).toEqual({ "tracking.tasks": ["read"] });
  });

  it("duplicates with the same matrix, as a Company Role", () => {
    const seeded = Role.create({
      id: "r1",
      workspaceId: "company-1",
      name: "Admin",
      permissions: PermissionSet.everything(),
      isSeed: true,
      by: "user-1",
      now: NOW,
    });
    const copy = seeded.duplicate({
      id: "r2",
      name: "Admin (copy)",
      by: "user-1",
      now: NOW,
    });
    expect(copy).toMatchObject({
      id: "r2",
      name: "Admin (copy)",
      isSeed: false,
    });
    expect(copy.permissions.equals(seeded.permissions)).toBe(true);
  });

  it("is under a Department or none, kept on an update that leaves it out (ADR CM-0050)", () => {
    expect(role().departmentId).toBeNull();
    const cashier = Role.create({
      id: "r2",
      workspaceId: "company-1",
      name: "Cashier",
      departmentId: "accounts",
      permissions: attendance,
      by: "user-1",
      now: NOW,
    });
    expect(cashier.departmentId).toBe("accounts");
    cashier.update({
      name: "Cashier",
      permissions: attendance,
      by: "u",
      now: NOW,
    });
    expect(cashier.departmentId).toBe("accounts");
    expect(
      cashier.duplicate({ id: "r3", name: "Cashier (copy)", by: "u", now: NOW })
        .departmentId,
    ).toBe("accounts");
    cashier.update({
      name: "Cashier",
      departmentId: "purchase",
      permissions: attendance,
      by: "u",
      now: NOW,
    });
    expect(cashier.departmentId).toBe("purchase");
    cashier.update({
      name: "Cashier",
      departmentId: null,
      permissions: attendance,
      by: "u",
      now: NOW,
    });
    expect(cashier.departmentId).toBeNull();
  });

  it("cannot be deleted twice", () => {
    const item = role();
    item.delete("user-1", NOW);
    expect(() => {
      item.delete("user-1", NOW);
    }).toThrow(DomainError);
  });

  it("keeps a default Role's name and never deletes it", () => {
    const seeded = Role.create({
      id: "r1",
      workspaceId: "company-1",
      name: "Site Engineer",
      permissions: attendance,
      isSeed: true,
      by: "user-1",
      now: NOW,
    });
    expect(() => {
      seeded.update({
        name: "Engineer",
        permissions: attendance,
        by: "user-1",
        now: NOW,
      });
    }).toThrow(
      expect.objectContaining({ code: "ROLE_DEFAULT_NAME_LOCKED" }) as Error,
    );
    // The description and matrix still change; spaces around the name are tidied.
    seeded.update({
      name: "  Site Engineer ",
      description: "On site",
      permissions: PermissionSet.everything(),
      by: "user-1",
      now: NOW,
    });
    expect(seeded).toMatchObject({
      name: "Site Engineer",
      description: "On site",
    });
    expect(() => {
      seeded.delete("user-1", NOW);
    }).toThrow(
      expect.objectContaining({
        code: "ROLE_IS_DEFAULT",
        kind: "conflict",
      }) as Error,
    );
    expect(seeded.deletedAt).toBeNull();
  });

  it("keeps the Owner Role's name, Department and empty matrix (ADR CM-0062 §3)", () => {
    const owner = Role.create({
      id: "r-owner",
      workspaceId: "company-1",
      name: "Owner",
      departmentId: "d-management",
      permissions: PermissionSet.empty(),
      isOwner: true,
      by: "user-1",
      now: NOW,
    });
    expect(owner).toMatchObject({ isOwner: true, isSeed: true });
    const locked = expect.objectContaining({
      code: "ROLE_OWNER_LOCKED",
      kind: "conflict",
    }) as Error;
    const edit = (changes: {
      name?: string;
      departmentId?: string | null;
      permissions?: PermissionSet;
    }) => {
      owner.update({
        name: changes.name ?? "Owner",
        departmentId: changes.departmentId,
        permissions: changes.permissions ?? PermissionSet.empty(),
        by: "user-1",
        now: NOW,
      });
    };
    expect(() => {
      edit({ name: "Proprietor" });
    }).toThrow(locked);
    expect(() => {
      edit({ departmentId: null });
    }).toThrow(locked);
    expect(() => {
      edit({ departmentId: "d-hr" });
    }).toThrow(locked);
    expect(() => {
      edit({ permissions: attendance });
    }).toThrow(locked);
    // Its description may change; the Department left out stays.
    owner.update({
      name: "Owner",
      description: "Runs the Company",
      permissions: PermissionSet.empty(),
      by: "user-1",
      now: NOW,
    });
    expect(owner).toMatchObject({
      description: "Runs the Company",
      departmentId: "d-management",
    });
    expect(() => {
      owner.delete("user-1", NOW);
    }).toThrow(expect.objectContaining({ code: "ROLE_IS_DEFAULT" }) as Error);
  });
});

describe("copyName", () => {
  it("numbers copies after the first and fits the name limit", () => {
    expect(copyName("Store Keeper", new Set())).toBe("Store Keeper (copy)");
    expect(copyName("Store Keeper", new Set(["store keeper (copy)"]))).toBe(
      "Store Keeper (copy 2)",
    );
    expect(copyName("x".repeat(100), new Set())).toHaveLength(100);
  });
});

describe("changedCells", () => {
  it("is every cell added or removed", () => {
    const after = PermissionSet.fromGrants({
      "labour.attendance": ["read", "delete"],
      "tracking.tasks": ["read"],
    });
    expect(changedCells(attendance, after).toGrants()).toEqual({
      "labour.attendance": ["create", "delete"],
      "tracking.tasks": ["read"],
    });
    expect(changedCells(attendance, attendance).size).toBe(0);
  });
});
