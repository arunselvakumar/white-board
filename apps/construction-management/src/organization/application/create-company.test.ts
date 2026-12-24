import { describe, expect, it, vi } from "vitest";

import { DomainError } from "@/src/shared-kernel/domain-error";
import type { DomainEvent } from "@/src/shared-kernel/events";

import { PermissionSet } from "@/src/shared-kernel/access";

import type { NewCompany } from "../domain/new-company";
import { Role } from "../domain/role";
import {
  CreateCompanyHandler,
  type CreateCompanyCommand,
} from "./create-company";

const NOW = new Date("2026-10-08T06:30:00Z");

const command: CreateCompanyCommand = {
  name: "  Anugraha Engineers  ",
  country: "IN",
  gstin: "33AAPFA0939F1ZM",
  pan: "AAPFA0939F",
  userId: "user-1",
  userName: "Arun Selva Kumar",
  userMobile: "+917708165767",
  userEmail: null,
};

function setup(storeFails = false) {
  const created: NewCompany[] = [];
  const events: DomainEvent[] = [];
  const directory = {
    createWorkspace: vi.fn(() => Promise.resolve({ workspaceId: "company-1" })),
    deleteWorkspace: vi.fn(() => Promise.resolve()),
  };
  const handler = new CreateCompanyHandler(
    directory,
    {
      create: (company) => {
        if (storeFails) return Promise.reject(new Error("db down"));
        created.push(company);
        return Promise.resolve();
      },
    },
    ({ workspaceId, by, now }) => [
      Role.create({
        id: "r1",
        workspaceId,
        name: "Admin",
        permissions: PermissionSet.everything(),
        isSeed: true,
        by,
        now,
      }),
    ],
    {
      dispatch: (raised) => {
        events.push(...raised);
        return Promise.resolve();
      },
    },
    () => NOW,
  );
  return { handler, directory, created, events };
}

describe("CreateCompanyHandler", () => {
  it("creates the Workspace with the caller as its one Owner", async () => {
    const { handler, directory, created, events } = setup();
    const result = await handler.execute(command);

    expect(directory.createWorkspace).toHaveBeenCalledWith({
      name: "Anugraha Engineers",
      ownerUserId: "user-1",
    });
    expect(result).toEqual({
      workspaceId: "company-1",
      name: "Anugraha Engineers",
    });
    expect(created).toHaveLength(1);
    expect(created[0]?.owner).toEqual({
      userId: "user-1",
      name: "Arun Selva Kumar",
      mobile: "+917708165767",
      email: null,
    });
    expect(created[0]?.roles.map((item) => item.name)).toEqual(["Admin"]);
    expect(created[0]?.ownerMember).toMatchObject({
      isOwner: true,
      status: "active",
      userId: "user-1",
    });
    expect(created[0]?.details.value).toMatchObject({
      currency: "INR",
      timezone: "Asia/Kolkata",
    });
    expect(events).toEqual([
      expect.objectContaining({
        type: "CompanyCreated",
        workspaceId: "company-1",
        ownerUserId: "user-1",
      }),
    ]);
  });

  it("requires a name", async () => {
    const { handler, directory } = setup();
    await expect(handler.execute({ ...command, name: "   " })).rejects.toThrow(
      DomainError,
    );
    expect(directory.createWorkspace).not.toHaveBeenCalled();
  });

  it("rejects a GSTIN that fails its check character or does not contain the PAN", async () => {
    const { handler } = setup();
    await expect(
      handler.execute({ ...command, gstin: "33AAPFA0939F1ZW" }),
    ).rejects.toMatchObject({ code: "GSTIN_INVALID" });
    await expect(
      handler.execute({ ...command, pan: "ABCPE1234F" }),
    ).rejects.toMatchObject({ code: "GSTIN_PAN_MISMATCH" });
  });

  it("drops GSTIN and PAN for a Company outside India", async () => {
    const { handler, created } = setup();
    await handler.execute({ ...command, country: "AE" });
    expect(created[0]?.details.value).toMatchObject({
      gstin: null,
      pan: null,
      currency: "AED",
    });
  });

  it("removes the Workspace again when the Owner's own mobile is refused", async () => {
    const { handler, directory, created, events } = setup();
    await expect(
      handler.execute({ ...command, userMobile: "+971501234567" }),
    ).rejects.toMatchObject({ code: "MOBILE_INVALID" });
    expect(directory.deleteWorkspace).toHaveBeenCalledWith("company-1");
    expect(created).toEqual([]);
    expect(events).toEqual([]);
  });

  it("removes the Workspace again when the rest fails", async () => {
    const { handler, directory, events } = setup(true);
    await expect(handler.execute(command)).rejects.toThrow("db down");
    expect(directory.deleteWorkspace).toHaveBeenCalledWith("company-1");
    expect(events).toEqual([]);
  });
});
