import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORD_TABLES } from "../infrastructure/record-directory";
import { FEED_TYPES } from "./feed-types";
import {
  changeArea,
  doneByActor,
  HIDDEN_ACTIONS,
  isProjectKind,
  isWorded,
  RECORD_KINDS,
  recordKindOfDocument,
  recordKindsIn,
  recordSentence,
} from "./record-changes";

function say(
  action: string,
  recordKind: string,
  {
    count = 1,
    name = "X",
    own = false,
  }: { count?: number; name?: string | null; own?: boolean } = {},
): string {
  const { lead, many, tail, named } = recordSentence({
    action,
    recordKind,
    count,
    named: name != null,
    own,
  });
  return [lead, many ?? (named ? name : null), tail].filter(Boolean).join(" ");
}

describe("recordSentence (ADR CM-0082 §1)", () => {
  it("says what someone did, to read after their name", () => {
    expect(say("purchase_order.approved", "purchase_order")).toBe(
      "approved Purchase Order X",
    );
    expect(say("task.created", "task")).toBe("added Task X");
    expect(say("vendor.deactivated", "vendor")).toBe(
      "marked Vendor X inactive",
    );
  });

  it("names the record a file, a remark or progress is on", () => {
    expect(say("task.progress_recorded", "task")).toBe(
      "recorded progress on Task X",
    );
    expect(say("procurement_document_file.added", "purchase_order")).toBe(
      "added a file to Purchase Order X",
    );
    expect(say("site_work_remark.created", "worksheet")).toBe(
      "added a remark to Worksheet X",
    );
  });

  it("says whom an entry without a name of its own is about", () => {
    expect(say("leave_request.approved", "leave_request")).toBe(
      "approved Leave of X",
    );
    expect(say("wage_payment.recorded", "wage_payment")).toBe(
      "recorded Wage Payment to X",
    );
  });

  it("names a person without saying what kind of record they are", () => {
    expect(say("employee.updated", "employee")).toBe("updated X");
    expect(say("employee.created", "employee")).toBe("added Employee X");
    expect(say("team_member.role_changed", "team_member")).toBe(
      "changed the Role of X",
    );
  });

  it("speaks of someone's own record as theirs", () => {
    const own = { own: true };
    expect(say("team_member.profile_updated", "team_member", own)).toBe(
      "updated their profile",
    );
    expect(say("leave_request.applied", "leave_request", own)).toBe(
      "applied for Leave",
    );
    expect(
      say("hrms_attendance.checked_in", "hrms_attendance_entry", own),
    ).toBe("checked in to HR attendance");
  });

  it("says signing in and passwords without a record", () => {
    expect(say("team_member.signed_in", "team_member")).toBe("signed in");
    expect(say("team_member.password_changed", "team_member")).toBe(
      "changed their password",
    );
    expect(say("team_member.password_set", "team_member")).toBe(
      "set a new password for X",
    );
    expect(doneByActor("team_member.sign_in_failed")).toBe(false);
    expect(doneByActor("team_member.signed_in")).toBe(true);
  });

  it("counts the records of a batch", () => {
    expect(say("task.completed", "task", { count: 3 })).toBe(
      "completed 3 Tasks",
    );
    expect(say("task.progress_recorded", "task", { count: 3 })).toBe(
      "recorded progress on 3 Tasks",
    );
    expect(
      say("labour_attendance.marked", "labour_attendance", { count: 12 }),
    ).toBe("marked Attendance of 12 Employees");
    expect(say("inquiry.created", "inquiry", { count: 2 })).toBe(
      "added 2 Inquiries",
    );
  });

  it("reads on its own when the record has no name", () => {
    expect(say("hrms_settings.updated", "hrms_settings", { name: null })).toBe(
      "updated Attendance and leave settings",
    );
    expect(say("leave_request.approved", "leave_request", { name: null })).toBe(
      "approved Leave",
    );
  });

  it("still reads as words for a kind or an action not listed yet", () => {
    expect(say("snag_photo.sent_back", "snag_photo")).toBe(
      "sent back Snag photo X",
    );
    expect(isWorded("snag_photo.sent_back")).toBe(false);
  });
});

describe("changeArea (ADR CM-0082 §4)", () => {
  it("keeps signing in apart from the member's own record", () => {
    const area = (action: string, recordKind = "team_member") =>
      changeArea({ action, recordKind });
    expect(area("team_member.signed_in")).toBe("access");
    expect(area("team_member.role_changed")).toBe("people");
    expect(area("snag_photo.sent_back", "snag_photo")).toBe("company");
  });
});

/** Every source file that could audit something. */
function sources(): string[] {
  const src = join(__dirname, "../..");
  return (
    readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
      // Notifications and backup parts have names of the same shape.
      .filter((file) => !/^messaging|backup-modules/.test(file))
      .map((file) => readFileSync(join(src, file), "utf8"))
  );
}

describe("the kinds of record", () => {
  it("puts every kind under one Type", () => {
    const listed = FEED_TYPES.flatMap((type) =>
      type === "all" || type === "check_ins" || type === "sign_ins"
        ? []
        : recordKindsIn(type),
    );
    expect([...listed].sort()).toEqual(Object.keys(RECORD_KINDS).sort());
  });

  it("knows the Project of every kind a Project's Activity shows", () => {
    // Recorded under the Material, with the Project in the event itself.
    const inEvent = ["stock_setting"];
    const without = Object.keys(RECORD_KINDS).filter(
      (key) =>
        isProjectKind(key) &&
        RECORD_TABLES[key]?.project == null &&
        !inEvent.includes(key),
    );
    expect(without).toEqual([]);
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
    ]);
    const audited = new Set(
      sources()
        .flatMap((text) => [...text.matchAll(/entityType: "([a-z_]+)"/g)])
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

  it("words every action a command audits", () => {
    const actions = new Set(
      sources()
        .flatMap((text) => [...text.matchAll(/"([a-z_]+)\.([a-z_]+)"/g)])
        .filter(([, kind = ""]) => kind in RECORD_KINDS)
        .map(([, kind = "", verb = ""]) => `${kind}.${verb}`),
    );
    expect(actions.size).toBeGreaterThan(200);
    // Add the verb to VERBS, ACTIONS or PLAIN_VERBS, or hide the action.
    expect(
      [...actions].filter(
        (action) => !isWorded(action) && !HIDDEN_ACTIONS.includes(action),
      ),
    ).toEqual([]);
  });

  it("hides whole actions only", () => {
    for (const action of HIDDEN_ACTIONS)
      expect(action).toMatch(/^[a-z_]+\.[a-z_]+$/);
  });
});
