import { describe, expect, it } from "vitest";

import { DomainError } from "@/src/shared-kernel/domain-error";

import {
  fakeDirectory,
  FakeLabourAttendanceStore,
  FakeLabourBackdatedGuard,
} from "./labour-attendance-fakes";
import {
  dayCode,
  formatHundredths,
  LabourAttendanceHandlers,
  type AttendanceEmployee,
  type MarkLabourDayInput,
} from "./labour-attendance-handlers";

const NOW = new Date("2026-10-08T06:00:00Z");
const TODAY = "2026-10-08"; // a Thursday
const YESTERDAY = "2026-10-07";

function employee(
  id: string,
  options: Partial<AttendanceEmployee> & { monthly?: boolean } = {},
): AttendanceEmployee {
  return {
    id,
    name:
      id === "dhuresh"
        ? "Dhuresh Nawin"
        : id === "kavitha"
          ? "Kavitha Murugan"
          : id,
    employeeCode: null,
    roleId: "labour",
    isActive: true,
    labourCategoryId: "mason",
    weeklyHolidays: [0],
    card: options.monthly
      ? {
          wageType: "monthly",
          wagePerDay: null,
          wagePerMonth: 3_100_000,
          overtimeWagePerHour: 15_000,
          workingHours: "8",
        }
      : {
          wageType: "daily",
          wagePerDay: 70_000,
          wagePerMonth: null,
          overtimeWagePerHour: 10_000,
          workingHours: "8",
        },
    ...options,
  };
}

function setup() {
  const store = new FakeLabourAttendanceStore(TODAY);
  store.add(employee("dhuresh"), "p1", "2026-09-01");
  store.add(employee("kavitha", { monthly: true }), "p1", "2026-09-01");
  store.add(employee("old", { isActive: false }), "p1", "2026-09-01");
  store.add(employee("moved"), "p1", "2026-09-01");
  store.transfer("moved", "p1", "p2", "2026-10-05");
  store.categories = [{ id: "mason", name: "Mason" }];
  const guard = new FakeLabourBackdatedGuard();
  // Each command a millisecond later, so updatedAt changes on every write.
  let tick = 0;
  const handlers = new LabourAttendanceHandlers(
    store,
    fakeDirectory({ p1: "Tower A", p2: "Villa" }),
    fakeDirectory({ mason: "Mason" }),
    fakeDirectory({ labour: "Labour" }),
    guard,
    () => new Date(NOW.getTime() + tick++),
  );
  return { store, guard, handlers };
}

const OWNER = { workspaceId: "w1", userId: "u1", role: "owner" as const };

function mark(overrides: Partial<MarkLabourDayInput> = {}): MarkLabourDayInput {
  return {
    actor: OWNER,
    projectId: "p1",
    date: TODAY,
    marks: [
      {
        employeeId: "dhuresh",
        status: "present",
        overtime: [{ labourCategoryId: "mason", hours: "1.5" }],
      },
      { employeeId: "kavitha", status: "half_day" },
    ],
    canCreate: true,
    canEdit: true,
    ...overrides,
  };
}

async function failure(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("expected a DomainError");
}

describe("LabourAttendanceHandlers.markDay", () => {
  it("prices many Labours and posts earned + overtime to the ledger", async () => {
    const { store, handlers, guard } = setup();
    const saved = await handlers.markDay(mark());
    expect(saved.map((day) => day.employeeName)).toEqual([
      "Dhuresh Nawin",
      "Kavitha Murugan",
    ]);
    expect(saved[0]).toMatchObject({
      earned: 70_000,
      overtimeHours: "1.5",
      overtimeAmount: 15_000,
      total: 85_000,
    });
    // No Site Engineer of the day any more (ADR CM-0055 §1).
    expect(saved[0]).not.toHaveProperty("siteEngineers");
    // Monthly: 31,000 ÷ 31 days × ½.
    expect(saved[1]?.earned).toBe(50_000);
    expect(store.balance("dhuresh")).toBe(85_000);
    expect(store.balance("kavitha")).toBe(50_000);
    expect(guard.checks).toEqual([{ action: "create", date: TODAY }]);
  });

  it("marks a Labour on two Projects on each of them the same day", async () => {
    const { store, handlers } = setup();
    store.alsoOn("dhuresh", "p2", "2026-10-01");
    const marks = [{ employeeId: "dhuresh", status: "present" as const }];
    await handlers.markDay(mark({ marks }));
    const [onVilla] = await handlers.markDay(mark({ projectId: "p2", marks }));
    expect(onVilla).toMatchObject({ employeeId: "dhuresh", earned: 70_000 });
    expect(store.balance("dhuresh")).toBe(140_000);
    const sheet = await handlers.sheet("w1", "p2", TODAY);
    expect(sheet.employees.map((row) => row.employeeId)).toEqual([
      "dhuresh",
      "moved",
    ]);
  });

  it("refuses inactive, off-project and unknown Labours with details.employeeId", async () => {
    const { handlers } = setup();
    const inactive = await failure(
      handlers.markDay(
        mark({ marks: [{ employeeId: "old", status: "present" }] }),
      ),
    );
    expect(inactive.code).toBe("EMPLOYEE_INACTIVE");
    expect(inactive.details).toMatchObject({ employeeId: "old" });

    const moved = await failure(
      handlers.markDay(
        mark({ marks: [{ employeeId: "moved", status: "present" }] }),
      ),
    );
    expect(moved.code).toBe("EMPLOYEE_NOT_ON_PROJECT");
    expect(moved.details).toMatchObject({ employeeId: "moved" });
    // Before the transfer the day belongs to p1.
    await handlers.markDay(
      mark({
        date: "2026-10-04",
        marks: [{ employeeId: "moved", status: "present" }],
      }),
    );

    const unknown = await failure(
      handlers.markDay(
        mark({ marks: [{ employeeId: "ghost", status: "present" }] }),
      ),
    );
    expect(unknown.kind).toBe("not_found");
  });

  it("refuses overtime on an absent day, unknown categories and future dates", async () => {
    const { handlers } = setup();
    const absent = await failure(
      handlers.markDay(
        mark({
          marks: [
            { employeeId: "kavitha", status: "present" },
            {
              employeeId: "dhuresh",
              status: "absent",
              overtime: [{ labourCategoryId: null, hours: 2 }],
            },
          ],
        }),
      ),
    );
    expect(absent.code).toBe("OVERTIME_ON_ABSENT_DAY");
    expect(absent.details).toMatchObject({ employeeId: "dhuresh" });

    const category = await failure(
      handlers.markDay(
        mark({
          marks: [
            {
              employeeId: "dhuresh",
              status: "present",
              overtime: [{ labourCategoryId: "welder", hours: 1 }],
            },
          ],
        }),
      ),
    );
    expect(category.code).toBe("LABOUR_CATEGORY_NOT_FOUND");

    const future = await failure(
      handlers.markDay(mark({ date: "2026-10-09" })),
    );
    expect(future.code).toBe("ATTENDANCE_DATE_IN_FUTURE");
  });

  it("re-marks with expected updatedAt, reversing and reposting; stale or missing → 409", async () => {
    const { store, handlers, guard } = setup();
    const [dhuresh] = await handlers.markDay(mark());
    if (dhuresh == null) throw new Error("no row");

    const missing = await failure(
      handlers.markDay(
        mark({ marks: [{ employeeId: "dhuresh", status: "absent" }] }),
      ),
    );
    expect(missing.code).toBe("ATTENDANCE_CHANGED");
    expect(missing.details).toEqual({ employeeId: "dhuresh" });

    const stale = await failure(
      handlers.markDay(
        mark({
          marks: [{ employeeId: "dhuresh", status: "absent" }],
          expected: { dhuresh: new Date("2026-01-01") },
        }),
      ),
    );
    expect(stale.code).toBe("ATTENDANCE_CHANGED");

    const noEdit = await failure(
      handlers.markDay(
        mark({
          marks: [{ employeeId: "dhuresh", status: "absent" }],
          expected: { dhuresh: dhuresh.updatedAt },
          canEdit: false,
        }),
      ),
    );
    expect(noEdit.code).toBe("PERMISSION_DENIED");

    const [again] = await handlers.markDay(
      mark({
        marks: [{ employeeId: "dhuresh", status: "absent" }],
        expected: { dhuresh: dhuresh.updatedAt },
      }),
    );
    expect(again?.id).toBe(dhuresh.id);
    expect(again?.total).toBe(0);
    expect(store.balance("dhuresh")).toBe(0);
    expect(guard.checks.at(-1)).toEqual({ action: "edit", date: TODAY });
    expect(store.audits).toContain("labour_attendance.updated");
  });

  it("keeps a saved overtime rate when a re-mark sends none", async () => {
    const { handlers } = setup();
    const [dhuresh] = await handlers.markDay(
      mark({
        marks: [
          {
            employeeId: "dhuresh",
            status: "present",
            overtime: [
              { labourCategoryId: "mason", hours: 1, ratePerHour: 20_000 },
            ],
          },
        ],
      }),
    );
    if (dhuresh == null) throw new Error("no row");
    // A member without Financial re-marks: the line comes back without a rate.
    const [again] = await handlers.markDay(
      mark({
        marks: [
          {
            employeeId: "dhuresh",
            status: "present",
            overtime: [{ labourCategoryId: "mason", hours: 2 }],
          },
        ],
        expected: { dhuresh: dhuresh.updatedAt },
      }),
    );
    expect(again?.overtimeAmount).toBe(40_000);
  });

  it("works out overtime from the times and keeps its saved rate on a re-mark", async () => {
    const { store, handlers } = setup();
    const [dhuresh] = await handlers.markDay(
      mark({
        marks: [
          {
            employeeId: "dhuresh",
            status: "present",
            checkIn: "08:00",
            checkOut: "19:30",
            overtime: [
              {
                labourCategoryId: "mason",
                fromTimes: true,
                ratePerHour: 12_000,
              },
              { labourCategoryId: "mason", hours: 1 },
            ],
          },
        ],
      }),
    );
    if (dhuresh == null) throw new Error("no row");
    expect(dhuresh).toMatchObject({
      checkIn: "08:00",
      checkOut: "19:30",
      breakMinutes: 60,
      workingHours: "8",
      workedHours: "10.5",
      overtime: [
        { hours: "2.5", ratePerHour: 12_000, amount: 30_000, fromTimes: true },
        { hours: "1", ratePerHour: 10_000, amount: 10_000, fromTimes: false },
      ],
      overtimeHours: "3.5",
    });
    expect(store.balance("dhuresh")).toBe(70_000 + 40_000);

    // A member without Financial changes the check-out: no rates come back.
    const [again] = await handlers.markDay(
      mark({
        marks: [
          {
            employeeId: "dhuresh",
            status: "present",
            checkIn: "08:00",
            checkOut: "20:00",
            overtime: [
              { labourCategoryId: "mason", hours: 1 },
              { labourCategoryId: "mason", fromTimes: true },
            ],
          },
        ],
        expected: { dhuresh: dhuresh.updatedAt },
      }),
    );
    expect(again?.overtime).toMatchObject([
      { hours: "1", ratePerHour: 10_000, fromTimes: false },
      { hours: "3", ratePerHour: 12_000, amount: 36_000, fromTimes: true },
    ]);
    expect(again?.workedHours).toBe("11");
  });

  it("refuses times on an Absent day with details.employeeId", async () => {
    const { handlers } = setup();
    const refused = await failure(
      handlers.markDay(
        mark({
          marks: [
            { employeeId: "dhuresh", status: "absent", checkIn: "09:00" },
          ],
        }),
      ),
    );
    expect(refused.code).toBe("TIMES_NEED_PRESENT");
    expect(refused.details).toMatchObject({
      field: "checkIn",
      employeeId: "dhuresh",
    });
  });

  it("applies the back-dated guard", async () => {
    const { handlers, guard } = setup();
    guard.refuse = "create";
    const refused = await failure(handlers.markDay(mark({ date: YESTERDAY })));
    expect(refused.code).toBe("BACKDATED_CREATE_BLOCKED");
  });
});

describe("LabourAttendanceHandlers paid leave and clear", () => {
  it("toggles Paid Leave on a leave day and clears days", async () => {
    const { store, handlers } = setup();
    const [leave] = await handlers.markDay(
      mark({ marks: [{ employeeId: "dhuresh", status: "on_leave" }] }),
    );
    if (leave == null) throw new Error("no row");
    expect(store.balance("dhuresh")).toBe(0);
    const paid = await handlers.setPaidLeave({
      actor: OWNER,
      attendanceId: leave.id,
      isPaidLeave: true,
      expectedUpdatedAt: leave.updatedAt,
    });
    expect(paid.isPaidLeave).toBe(true);
    expect(store.balance("dhuresh")).toBe(70_000);

    const stale = await failure(
      handlers.setPaidLeave({
        actor: OWNER,
        attendanceId: leave.id,
        isPaidLeave: false,
        expectedUpdatedAt: leave.updatedAt,
      }),
    );
    expect(stale.code).toBe("ATTENDANCE_CHANGED");

    await handlers.clearDay({
      actor: OWNER,
      projectId: "p1",
      date: TODAY,
      employeeIds: ["dhuresh"],
      expected: { dhuresh: paid.updatedAt },
    });
    expect(store.balance("dhuresh")).toBe(0);
    const gone = await failure(
      handlers.clearDay({
        actor: OWNER,
        projectId: "p1",
        date: TODAY,
        employeeIds: ["dhuresh"],
        expected: { dhuresh: paid.updatedAt },
      }),
    );
    expect(gone.code).toBe("ATTENDANCE_NOT_FOUND");
    expect(gone.details).toEqual({ employeeId: "dhuresh" });
  });

  it("refuses Paid Leave on a day that is not On Leave", async () => {
    const { handlers } = setup();
    const [present] = await handlers.markDay(
      mark({ marks: [{ employeeId: "dhuresh", status: "present" }] }),
    );
    if (present == null) throw new Error("no row");
    const refused = await failure(
      handlers.setPaidLeave({
        actor: OWNER,
        attendanceId: present.id,
        isPaidLeave: true,
        expectedUpdatedAt: present.updatedAt,
      }),
    );
    expect(refused.code).toBe("PAID_LEAVE_NEEDS_LEAVE");
  });
});

describe("LabourAttendanceHandlers and Check-In's flags (ADR CM-0043)", () => {
  /** Marks Dhuresh, then flags the day as Check-In would have written it. */
  async function checkedInDay(
    handlers: LabourAttendanceHandlers,
    store: FakeLabourAttendanceStore,
    status: "present" | "on_leave" = "present",
  ) {
    const timed =
      status === "present"
        ? { checkIn: "09:00", checkOut: "18:00", breakMinutes: 45 }
        : {};
    const [day] = await handlers.markDay(
      mark({ marks: [{ employeeId: "dhuresh", status, ...timed }] }),
    );
    if (day == null) throw new Error("no row");
    const stored = store.days.get(day.id);
    if (stored == null) throw new Error("no stored row");
    stored.fromCheckIn = true;
    stored.timesFromCheckIn = status === "present";
    return day;
  }

  function sheetSave(
    times: { checkIn?: string; checkOut?: string; breakMinutes?: number },
    updatedAt: Date | undefined,
  ): MarkLabourDayInput {
    return mark({
      marks: [{ employeeId: "dhuresh", status: "half_day", ...times }],
      expected: { dhuresh: updatedAt ?? new Date(0) },
    });
  }

  it("saves a new day from the sheet with neither flag", async () => {
    const { store, handlers } = setup();
    const [day] = await handlers.markDay(
      mark({
        marks: [{ employeeId: "dhuresh", status: "present", checkIn: "09:00" }],
      }),
    );
    expect(day?.timesFromCheckIn).toBe(false);
    expect(store.days.get(day?.id ?? "")).toMatchObject({
      fromCheckIn: false,
      timesFromCheckIn: false,
    });
  });

  it("turns fromCheckIn off on a sheet save and keeps the log's times only while sent back unchanged", async () => {
    const { store, handlers } = setup();
    const day = await checkedInDay(handlers, store);
    const [same] = await handlers.markDay(
      sheetSave(
        { checkIn: "09:00", checkOut: "18:00", breakMinutes: 45 },
        day.updatedAt,
      ),
    );
    expect(same?.timesFromCheckIn).toBe(true);
    expect(store.days.get(day.id)).toMatchObject({
      status: "half_day",
      fromCheckIn: false,
      timesFromCheckIn: true,
    });

    const [typed] = await handlers.markDay(
      sheetSave(
        { checkIn: "09:00", checkOut: "17:30", breakMinutes: 45 },
        same?.updatedAt,
      ),
    );
    expect(typed?.timesFromCheckIn).toBe(false);
    expect(store.days.get(day.id)).toMatchObject({
      fromCheckIn: false,
      timesFromCheckIn: false,
    });

    // Once off, the same times sent again do not turn it back on.
    const [again] = await handlers.markDay(
      sheetSave(
        { checkIn: "09:00", checkOut: "17:30", breakMinutes: 45 },
        typed?.updatedAt,
      ),
    );
    expect(again?.timesFromCheckIn).toBe(false);
  });

  it("drops the log's times when the sheet sends a different break or no times", async () => {
    const { store, handlers } = setup();
    const day = await checkedInDay(handlers, store);
    // No break sent: the 60-minute default, not the log's 45.
    const [noBreak] = await handlers.markDay(
      sheetSave({ checkIn: "09:00", checkOut: "18:00" }, day.updatedAt),
    );
    expect(noBreak?.breakMinutes).toBe(60);
    expect(noBreak?.timesFromCheckIn).toBe(false);

    const stored = store.days.get(day.id);
    if (stored == null) throw new Error("no stored row");
    stored.timesFromCheckIn = true;
    const [none] = await handlers.markDay(sheetSave({}, stored.updatedAt));
    expect(none?.checkIn).toBeNull();
    expect(none?.timesFromCheckIn).toBe(false);
  });

  it("Mark Paid Leave turns fromCheckIn off and carries timesFromCheckIn over", async () => {
    const { store, handlers } = setup();
    const day = await checkedInDay(handlers, store, "on_leave");
    const stored = store.days.get(day.id);
    if (stored == null) throw new Error("no stored row");
    // The database refuses this without times; here it shows the flag is
    // carried over, not reset.
    stored.timesFromCheckIn = true;
    const paid = await handlers.setPaidLeave({
      actor: OWNER,
      attendanceId: day.id,
      isPaidLeave: true,
      expectedUpdatedAt: day.updatedAt,
    });
    expect(paid.timesFromCheckIn).toBe(true);
    expect(store.days.get(day.id)).toMatchObject({
      isPaidLeave: true,
      fromCheckIn: false,
      timesFromCheckIn: true,
    });
  });
});

describe("LabourAttendanceHandlers queries", () => {
  it("builds the sheet with weekly-holiday and yesterday hints", async () => {
    const { handlers } = setup();
    await handlers.markDay(
      mark({
        date: YESTERDAY,
        marks: [
          { employeeId: "dhuresh", status: "half_day", shift: "Shift 1" },
        ],
      }),
    );
    const sunday = await handlers.sheet("w1", "p1", "2026-10-04");
    expect(
      sunday.employees.map((row) => [row.name, row.suggestedStatus]),
    ).toEqual([
      ["Dhuresh Nawin", "holiday"],
      ["Kavitha Murugan", "holiday"],
      ["moved", "holiday"],
    ]);
    const today = await handlers.sheet("w1", "p1", TODAY);
    expect(today.employees.map((row) => row.name)).toEqual([
      "Dhuresh Nawin",
      "Kavitha Murugan",
    ]);
    expect(today.employees[0]).toMatchObject({
      suggestedStatus: "half_day",
      yesterday: { status: "half_day", shift: "Shift 1" },
      canMark: true,
      attendance: null,
      labourCategory: { id: "mason", name: "Mason" },
      role: { id: "labour", name: "Labour" },
    });
    expect(today.labourCategories).toEqual([{ id: "mason", name: "Mason" }]);
    expect(today).not.toHaveProperty("supervisors");
    expect(today.employees[0]).not.toHaveProperty("supervisor");
  });

  it("shows working hours and yesterday's times on the sheet", async () => {
    const { handlers } = setup();
    await handlers.markDay(
      mark({
        date: YESTERDAY,
        marks: [
          {
            employeeId: "dhuresh",
            status: "present",
            checkIn: "22:00",
            checkOut: "07:00",
            breakMinutes: 30,
          },
        ],
      }),
    );
    await handlers.markDay(
      mark({
        marks: [{ employeeId: "kavitha", status: "present", checkIn: "09:00" }],
      }),
    );
    const sheet = await handlers.sheet("w1", "p1", TODAY);
    expect(sheet.employees[0]).toMatchObject({
      workingHoursPerDay: "8",
      yesterday: {
        status: "present",
        checkIn: "22:00",
        checkOut: "07:00",
        breakMinutes: 30,
      },
      attendance: null,
    });
    expect(sheet.employees[1]).toMatchObject({
      yesterday: null,
      attendance: {
        checkIn: "09:00",
        checkOut: null,
        breakMinutes: 60,
        workingHours: "8",
        workedHours: null,
      },
    });
    const [night] = (
      await handlers.sheet("w1", "p1", YESTERDAY)
    ).employees.flatMap((row) => (row.attendance == null ? [] : [row]));
    expect(night?.attendance?.workedHours).toBe("8.5");
  });

  it("totals the month grid per Labour", async () => {
    const { handlers } = setup();
    await handlers.markDay(mark({ date: "2026-10-01" }));
    await handlers.markDay(
      mark({
        date: "2026-10-02",
        marks: [
          { employeeId: "dhuresh", status: "on_leave", isPaidLeave: true },
          { employeeId: "kavitha", status: "holiday" },
        ],
      }),
    );
    const grid = await handlers.month("w1", "p1", "2026-10");
    expect(grid.dates).toHaveLength(31);
    const dhuresh = grid.employees.find((row) => row.employeeId === "dhuresh");
    expect(dhuresh?.days.map((day) => day.code)).toEqual(["P", "PL"]);
    expect(dhuresh?.totals).toMatchObject({
      present: 1,
      paidLeave: 1,
      overtimeHours: "1.5",
      earned: 140_000,
      overtimeAmount: 15_000,
      total: 155_000,
    });
    const kavitha = grid.employees.find((row) => row.employeeId === "kavitha");
    expect(kavitha?.totals).toMatchObject({
      halfDay: 1,
      holiday: 1,
      earned: 150_000,
    });
    expect(grid.dayCounts[0]).toEqual({
      date: "2026-10-01",
      present: 1,
      halfDay: 1,
      marked: 2,
    });
  });

  it("formats codes and hours", () => {
    expect(dayCode("on_leave", false)).toBe("L");
    expect(dayCode("holiday", false)).toBe("HO");
    expect(formatHundredths(250)).toBe("2.5");
    expect(formatHundredths(1025)).toBe("10.25");
  });
});

describe("LabourAttendanceHandlers company-wide (ADR CM-0057)", () => {
  const ALL = { projectIds: null, noProject: true };

  function company() {
    const made = setup();
    made.store.addWithoutProject(employee("arul"));
    made.store.alsoOn("kavitha", "p2", "2026-09-01");
    return made;
  }

  function markAll(
    handlers: LabourAttendanceHandlers,
    groups: Parameters<LabourAttendanceHandlers["markCompanyDay"]>[0]["groups"],
    scope: Parameters<
      LabourAttendanceHandlers["markCompanyDay"]
    >[0]["scope"] = ALL,
  ) {
    return handlers.markCompanyDay({
      actor: OWNER,
      date: TODAY,
      scope,
      groups,
      canCreate: true,
      canEdit: true,
    });
  }

  it("lists every active Employee at each Project, and those on none", async () => {
    const { handlers } = company();
    const sheet = await handlers.companySheet("w1", ALL, TODAY);
    expect(
      sheet.employees.map((row) => [row.name, row.project?.name, row.places]),
    ).toEqual([
      ["arul", undefined, 1],
      ["Dhuresh Nawin", "Tower A", 1],
      ["Kavitha Murugan", "Tower A", 2],
      ["Kavitha Murugan", "Villa", 2],
      ["moved", "Villa", 1],
    ]);
    expect(sheet.employees.every((row) => row.canMark)).toBe(true);
  });

  it("leaves out what the viewer may not see, without calling it No Project", async () => {
    const { handlers } = company();
    const sheet = await handlers.companySheet(
      "w1",
      { projectIds: ["p1"], noProject: false },
      TODAY,
    );
    expect(sheet.employees.map((row) => [row.name, row.project?.name])).toEqual(
      [
        ["Dhuresh Nawin", "Tower A"],
        ["Kavitha Murugan", "Tower A"],
      ],
    );
    const error = await failure(
      markAll(
        handlers,
        [
          {
            projectId: "p2",
            marks: [{ employeeId: "moved", status: "present" }],
          },
        ],
        { projectIds: ["p1"], noProject: true },
      ),
    );
    expect(error).toMatchObject({
      code: "PERMISSION_DENIED",
      kind: "forbidden",
    });
  });

  it("marks several places in one save, and pays a day under no Project", async () => {
    const { store, handlers, guard } = company();
    const saved = await markAll(handlers, [
      { projectId: null, marks: [{ employeeId: "arul", status: "present" }] },
      { projectId: "p1", marks: [{ employeeId: "dhuresh", status: "absent" }] },
      {
        projectId: "p2",
        marks: [{ employeeId: "moved", status: "half_day" }],
      },
    ]);
    expect(saved).toBe(3);
    expect(store.balance("arul")).toBe(70_000);
    expect(store.ledger.find((row) => row.partyId === "arul")).toMatchObject({
      projectId: null,
      kind: "earned",
    });
    expect(guard.checks).toEqual([{ action: "create", date: TODAY }]);
    const sheet = await handlers.companySheet("w1", ALL, TODAY);
    expect(sheet.totals).toMatchObject({
      marked: 3,
      present: 1,
      halfDay: 1,
      absent: 1,
    });
  });

  it("saves nothing when one row is refused, and names its place", async () => {
    const { store, handlers } = company();
    const error = await failure(
      markAll(handlers, [
        { projectId: null, marks: [{ employeeId: "arul", status: "present" }] },
        {
          projectId: "p1",
          marks: [{ employeeId: "moved", status: "present" }],
        },
      ]),
    );
    expect(error.code).toBe("EMPLOYEE_NOT_ON_PROJECT");
    expect(error.details).toEqual({ employeeId: "moved", projectId: "p1" });
    expect(store.days.size).toBe(0);
  });

  it("refuses no Project for an Employee on one, until a day is already there", async () => {
    const { store, handlers } = company();
    const marks = [{ employeeId: "dhuresh", status: "present" as const }];
    expect(
      (await failure(markAll(handlers, [{ projectId: null, marks }]))).code,
    ).toBe("EMPLOYEE_NOT_WITHOUT_PROJECT");

    // Marked under no Project, then put on one from an earlier day: the day
    // stays on the sheet and can be cleared.
    await markAll(handlers, [
      { projectId: null, marks: [{ employeeId: "arul", status: "present" }] },
    ]);
    store.history.set("arul", [{ date: "2026-10-01", off: null, onto: "p1" }]);
    const sheet = await handlers.companySheet("w1", ALL, TODAY);
    const rows = sheet.employees.filter((row) => row.name === "arul");
    expect(
      rows.map((row) => [row.project?.name, row.canMark, row.places]),
    ).toEqual([
      [undefined, true, 2],
      ["Tower A", true, 2],
    ]);
    await handlers.clearCompanyDay({
      actor: OWNER,
      date: TODAY,
      scope: ALL,
      groups: [
        {
          projectId: null,
          employeeIds: ["arul"],
          expected: { arul: rows[0]?.attendance?.updatedAt ?? new Date(0) },
        },
      ],
    });
    expect(store.balance("arul")).toBe(0);
  });

  it("refuses the same Project twice in one save", async () => {
    const { handlers } = company();
    const group = {
      projectId: "p1",
      marks: [{ employeeId: "dhuresh", status: "present" as const }],
    };
    expect((await failure(markAll(handlers, [group, group]))).code).toBe(
      "PROJECT_REPEATED",
    );
  });

  it("counts a date at two Projects once by the better status, and pays both", async () => {
    const { handlers } = company();
    await markAll(handlers, [
      { projectId: "p1", marks: [{ employeeId: "kavitha", status: "absent" }] },
      {
        projectId: "p2",
        marks: [{ employeeId: "kavitha", status: "half_day" }],
      },
    ]);
    const month = await handlers.companyMonth("w1", ALL, "2026-10");
    expect(month.projectId).toBeNull();
    const row = month.employees.find((item) => item.employeeId === "kavitha");
    expect(row?.days).toMatchObject([
      { date: TODAY, code: "H", earned: 50_000 },
    ]);
    expect(row?.totals).toMatchObject({ halfDay: 1, absent: 0, total: 50_000 });
    expect(month.dayCounts).toEqual([
      { date: TODAY, present: 0, halfDay: 1, marked: 1 },
    ]);
    // Everyone active is listed, marked or not.
    expect(month.employees.map((item) => item.name)).toEqual([
      "arul",
      "Dhuresh Nawin",
      "Kavitha Murugan",
      "moved",
    ]);
  });
});
