import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORD_TABLES } from "../infrastructure/record-directory";
import {
  HIDDEN_ACTIONS,
  RECORD_AREAS,
  RECORD_KINDS,
  recordArea,
  recordKindOfDocument,
  recordKindsIn,
  recordSentence,
} from "./record-changes";

function say(
  action: string,
  recordKind: string,
  { count = 1, name = "X" }: { count?: number; name?: string | null } = {},
): string {
  const { lead, many, tail } = recordSentence({
    action,
    recordKind,
    count,
    named: name != null,
  });
  return [lead, many ?? name, tail].filter(Boolean).join(" ");
}

describe("recordSentence (ADR CM-0080 §4)", () => {
  it("puts what happened after the record's name", () => {
    expect(say("purchase_order.approved", "purchase_order")).toBe(
      "Purchase Order X approved",
    );
    expect(say("task.created", "task")).toBe("Task X added");
    expect(say("vendor.deactivated", "vendor")).toBe(
      "Vendor X marked inactive",
    );
  });

  it("puts a change to a part of the record before it", () => {
    expect(say("task.progress_recorded", "task")).toBe(
      "Progress recorded on Task X",
    );
    expect(say("procurement_document_file.added", "purchase_order")).toBe(
      "File added to Purchase Order X",
    );
    expect(say("site_work_remark.created", "worksheet")).toBe(
      "Remark added to Worksheet X",
    );
  });

  it("says whom an entry without a name of its own is about", () => {
    expect(say("leave_request.approved", "leave_request")).toBe(
      "Leave of X approved",
    );
    expect(say("wage_payment.recorded", "wage_payment")).toBe(
      "Wage Payment to X recorded",
    );
  });

  it("counts the records of a batch", () => {
    expect(say("task.completed", "task", { count: 3 })).toBe(
      "3 Tasks completed",
    );
    expect(say("task.progress_recorded", "task", { count: 3 })).toBe(
      "Progress recorded on 3 Tasks",
    );
    expect(
      say("labour_attendance.marked", "labour_attendance", { count: 12 }),
    ).toBe("Attendance of 12 Employees marked");
    expect(say("inquiry.created", "inquiry", { count: 2 })).toBe(
      "2 Inquiries added",
    );
  });

  it("reads on its own when the record has no name", () => {
    expect(say("hrms_settings.updated", "hrms_settings", { name: null })).toBe(
      "Attendance and leave settings updated",
    );
    expect(say("leave_request.approved", "leave_request", { name: null })).toBe(
      "Leave approved",
    );
  });

  it("still reads as words for a kind or an action not listed yet", () => {
    expect(say("snag_photo.sent_back", "snag_photo")).toBe(
      "Snag photo X sent back",
    );
    expect(recordArea("snag_photo")).toBe("company");
  });
});

describe("the kinds of record", () => {
  it("puts every kind in one area", () => {
    const listed = RECORD_AREAS.flatMap((area) => recordKindsIn(area));
    expect([...listed].sort()).toEqual(Object.keys(RECORD_KINDS).sort());
  });

  it("reads names only for kinds it can word", () => {
    for (const key of Object.keys(RECORD_TABLES))
      expect(RECORD_KINDS, key).toHaveProperty(key);
  });

  it("knows a document's kind by the name its files and remarks use", () => {
    expect(recordKindOfDocument("equipment_usage")).toBe("equipment_sheet");
    expect(recordKindOfDocument("worksheet")).toBe("worksheet");
  });

  it("words every kind of record a command audits", () => {
    /** Never shown under their own kind. */
    const elsewhere = new Set([
      // Every action on them is hidden.
      "check_in",
      "member_preference",
      "month_lock",
      "subscription_order",
      "backup_job",
    ]);
    const src = join(__dirname, "../..");
    const audited = new Set(
      readdirSync(src, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
        .flatMap((file) => [
          ...readFileSync(join(src, file), "utf8").matchAll(
            /entityType: "([a-z_]+)"/g,
          ),
        ])
        .map((match) => match[1] ?? ""),
    );
    expect(audited.size).toBeGreaterThan(50);
    const missing = [...audited].filter(
      (key) =>
        !(key in RECORD_KINDS) &&
        !elsewhere.has(key) &&
        // Shown as an entry about their document.
        !/_(document_file|remark)$/.test(key),
    );
    expect(missing).toEqual([]);
  });

  it("hides whole actions only", () => {
    for (const action of HIDDEN_ACTIONS)
      expect(action).toMatch(/^[a-z_]+\.[a-z_]+$/);
  });
});
