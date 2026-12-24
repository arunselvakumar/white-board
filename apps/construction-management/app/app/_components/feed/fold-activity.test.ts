import { describe, expect, it } from "vitest";

import {
  addedWithSignIn,
  foldActivity,
  mergedChanges,
  threadEntry,
  timesChanged,
  type ActivityEntry,
  type RecordEntry,
} from "./fold-activity";

const DAY = "2026-12-24";
let made = 0;

function base(time: string, comments = 0) {
  made += 1;
  return {
    id: `e${String(made)}`,
    date: DAY,
    recordedAt: new Date(`${DAY}T${time}:00+05:30`).toISOString(),
    by: "Priya Raman",
    byId: "priya",
    comments: { count: comments, latest: [] },
  };
}

function checkIn(time: string, project: string, voided = false): ActivityEntry {
  return {
    ...base(time),
    kind: "check_in",
    action: "check_in",
    project: { id: project, name: project, canOpen: true },
    voided: voided ? { reason: "Wrong", by: null } : null,
  } as unknown as ActivityEntry;
}

function change(
  time: string,
  action: string,
  over: Partial<RecordEntry> & { count?: number } = {},
): RecordEntry {
  const { count = 0, ...rest } = over;
  return {
    ...base(time, count),
    kind: "record",
    action,
    about: "chithra",
    changed: [],
    ...rest,
  } as unknown as RecordEntry;
}

const sizes = (entries: ActivityEntry[]) =>
  foldActivity(entries).map((group) => group.entries.length);

describe("foldActivity (ADR CM-0082 §5)", () => {
  it("gathers people who checked in at one Project, past what others did", () => {
    expect(
      sizes([
        checkIn("09:30", "sky"),
        change("09:20", "task.created"),
        checkIn("09:10", "palm"),
        checkIn("09:00", "sky"),
        checkIn("08:10", "sky"),
        checkIn("07:00", "sky"),
      ]),
    ).toEqual([3, 1, 1, 1]);
  });

  it("leaves a voided entry on its own", () => {
    expect(
      sizes([
        checkIn("09:30", "sky"),
        checkIn("09:20", "sky", true),
        checkIn("09:10", "sky"),
      ]),
    ).toEqual([2, 1]);
  });

  it("gathers one person's changes to one record, and no other action", () => {
    const updated = "employee.updated";
    expect(
      sizes([
        change("11:04", updated),
        change("11:03", updated, { byId: "ravi" }),
        change("11:02", updated),
        change("11:01", updated, { about: "kumar" }),
        change("10:40", updated),
      ]),
    ).toEqual([2, 1, 1, 1]);
    expect(
      sizes([
        change("11:04", "purchase_order.approved"),
        change("11:03", "purchase_order.approved"),
      ]),
    ).toEqual([1, 1]);
  });

  it("shows an Employee added with a sign-in as one entry", () => {
    const groups = foldActivity([
      change("11:04", "employee.created"),
      change("11:04", "team_member.account_created"),
      change("11:04", "team_member.invited"),
      change("11:04", "employee.created", { about: "kumar" }),
      change("10:40", "team_member.invited", { about: "kumar" }),
    ]);
    expect(groups.map((group) => group.entries.length)).toEqual([3, 1, 1]);
    expect(groups.map(timesChanged)).toEqual([1, 1, 1]);
    expect(groups.map(addedWithSignIn)).toEqual([true, false, false]);
  });

  it("never puts two entries with comments in one group", () => {
    const groups = foldActivity([
      change("11:04", "task.updated"),
      change("11:03", "task.updated", { count: 2 }),
      change("11:02", "task.updated", { count: 1 }),
    ]);
    expect(groups.map((group) => group.entries.length)).toEqual([2, 1]);
    expect(groups.map((group) => threadEntry(group).comments.count)).toEqual([
      2, 1,
    ]);
  });
});

describe("mergedChanges", () => {
  const name = (from: string, to: string) => ({
    key: "name",
    label: "Name",
    from,
    to,
    shown: true,
  });

  it("goes from the first value to the last", () => {
    expect(
      mergedChanges([
        change("11:04", "employee.updated", { changed: [name("B", "C")] }),
        change("11:02", "employee.updated", { changed: [name("A", "B")] }),
      ]),
    ).toEqual([name("A", "C")]);
  });

  it("says nothing of what was put back", () => {
    expect(
      mergedChanges([
        change("11:04", "employee.updated", { changed: [name("B", "A")] }),
        change("11:02", "employee.updated", { changed: [name("A", "B")] }),
      ]),
    ).toEqual([]);
  });
});
