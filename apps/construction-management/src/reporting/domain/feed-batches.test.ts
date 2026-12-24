import { describe, expect, it } from "vitest";

import type { AuditChange } from "@/src/shared-kernel/audit-reader";

import { batchChanges, batchNote } from "./feed-batches";

const AT = new Date("2026-12-23T20:00:00Z");

function change(over: Partial<AuditChange> = {}): AuditChange {
  return {
    id: "3",
    action: "task.completed",
    entityType: "task",
    entityId: "task-1",
    actorUserId: "user-1",
    occurredAt: AT,
    documentType: null,
    documentId: null,
    label: "Slab",
    projectId: null,
    note: null,
    period: null,
    changed: null,
    roleId: null,
    device: null,
    ...over,
  };
}

describe("batchChanges (ADR CM-0080 §3)", () => {
  it("makes one entry of what one command did", () => {
    const [batch, ...rest] = batchChanges(
      [change(), change({ id: "2", entityId: "task-2" })],
      "Asia/Kolkata",
    );
    expect(rest).toEqual([]);
    expect(batch?.records).toEqual([
      { kind: "task", id: "task-1" },
      { kind: "task", id: "task-2" },
    ]);
    // The day it was recorded in the Company's time zone, 1:30 am there.
    expect(batch?.key).toMatchObject({ id: "3", date: "2026-12-24" });
  });

  it("keeps another moment, member, action or kind apart", () => {
    const others = [
      change({ id: "2", occurredAt: new Date(AT.getTime() - 1) }),
      change({ id: "2", actorUserId: "user-2" }),
      change({ id: "2", action: "task.deleted" }),
      change({ id: "2", entityType: "issue" }),
    ];
    for (const other of others)
      expect(batchChanges([change(), other], "Asia/Kolkata")).toHaveLength(2);
  });

  it("counts several files on one document as one record, the document", () => {
    const file = (id: string) =>
      change({
        id,
        action: "site_work_document_file.added",
        entityType: "site_work_document_file",
        entityId: `file-${id}`,
        documentType: "equipment_usage",
        documentId: "sheet-1",
      });
    const [batch] = batchChanges([file("2"), file("1")], "Asia/Kolkata");
    expect(batch?.records).toEqual([
      { kind: "equipment_sheet", id: "sheet-1" },
    ]);
    expect(batch?.changes).toHaveLength(2);
  });
});

describe("batchNote", () => {
  it("gives the day or month, then why", () => {
    expect(batchNote([change({ period: "2026-12-05" })])).toBe("5 Dec 2026");
    expect(
      batchNote([change({ period: "2026-12", note: "Paid by cheque" })]),
    ).toBe("Dec 2026 · Paid by cheque");
  });

  it("leaves out what differs across the batch", () => {
    expect(
      batchNote([
        change({ note: "Wrong rate", period: "2026-12-05" }),
        change({ note: "Wrong party", period: "2026-12-05" }),
      ]),
    ).toBe("5 Dec 2026");
    expect(batchNote([change({ note: "Why" }), change()])).toBeNull();
    expect(batchNote([change({ period: "soon" })])).toBeNull();
  });
});
