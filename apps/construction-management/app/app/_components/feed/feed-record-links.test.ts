import { describe, expect, it } from "vitest";

import { feedRecordHref } from "./feed-record-links";

describe("feedRecordHref (ADR CM-0080 §4)", () => {
  const task = {
    kind: "task",
    id: "t1",
    name: "Slab",
    projectId: "p1",
    canOpen: true,
  };

  it("opens a record inside its Project, or on its own page", () => {
    expect(feedRecordHref(task)).toBe("/app/projects/p1/tasks/t1");
    expect(feedRecordHref({ ...task, kind: "supplier", projectId: null })).toBe(
      "/app/masters/suppliers/t1",
    );
    // A Project is on itself.
    expect(feedRecordHref({ ...task, kind: "project", id: "p1" })).toBe(
      "/app/projects/p1",
    );
  });

  it("opens nothing for a deleted record or a kind without a page", () => {
    expect(feedRecordHref({ ...task, canOpen: false })).toBeNull();
    expect(feedRecordHref({ ...task, projectId: null })).toBeNull();
    expect(feedRecordHref({ ...task, kind: "invoice" })).toBeNull();
  });
});
