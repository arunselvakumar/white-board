import type { ActivityKey } from "@/src/shared-kernel/activity-key";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

import type { CheckInAction, CheckInPersonKind } from "../domain/check-in";

/**
 * What the labour context gives the Activity feeds (ADR CM-0038 §1): rows
 * read from its own history (transfers, attendance and the Employee's audit
 * events), each with its place in the feed. Ids only; the composition
 * names Projects and people and decides what the viewer may open.
 *
 * Every read takes the same keyset (`before`) and returns at most `limit`
 * rows in feed order, so the composition can merge them.
 */

/** Ranks within one effective date and recorded time; higher shows first. */
export const LABOUR_ACTIVITY_RANK = {
  added: 0,
  activated: 1,
  deactivated: 1,
  project_added: 2,
  transferred: 3,
  project_removed: 4,
  attendance: 5,
  attendance_changed: 6,
  attendance_cleared: 7,
  check_in: 8,
} as const;

/** The Project feed's Employee entries; check-in entries rank above them. */
export const PROJECT_LABOUR_ACTIVITY_RANK = {
  employee_added: 2,
  transferred_in: 3,
  transferred_out: 4,
  employee_removed: 5,
} as const;

export const PROJECT_CHECK_IN_ACTIVITY_RANK = 8;

/** An attendance status as the sheet shows it; On Leave that is paid reads Paid Leave. */
export type AttendanceLabel =
  "present" | "half_day" | "absent" | "on_leave" | "paid_leave" | "holiday";

/** One person's feed: an Employee's or a Vendor's. */
export type PersonActivityWindow = {
  workspaceId: string;
  before: ActivityKey | null;
  limit: number;
  /** Only entries about this Project. */
  projectId: string | null;
  /** The Projects the viewer may open; null for every Project (the Owner). */
  visibleProjectIds: readonly string[] | null;
  /** Effective dates, inclusive. */
  from: CalendarDate | null;
  to: CalendarDate | null;
};

export type LabourActivityWindow = PersonActivityWindow & {
  employeeId: string;
};

/** Whose check-in entries one person's feed reads. */
export type PersonCheckInWindow = PersonActivityWindow & {
  /** Entries under no Project too (ADR CM-0058). */
  noProject: boolean;
  person: { kind: CheckInPersonKind; id: string };
};

/** A Vendor put on, or taken off, one Project by one audited command. */
export type VendorProjectChange = {
  projectId: string;
  change: "added" | "removed";
  /** The audit event's id. */
  eventId: string;
  occurredAt: Date;
  by: string;
};

export type LabourMoveRow = {
  key: ActivityKey;
  kind: "project_added" | "project_removed" | "transferred";
  fromProjectId: string | null;
  toProjectId: string | null;
  remark: string | null;
  by: string;
};

export type LabourAttendanceRow = {
  key: ActivityKey;
  kind: "attendance";
  /** Null: marked under no Project (ADR CM-0057). */
  projectId: string | null;
  status: AttendanceLabel;
  shift: string | null;
  /** `HH:MM`, Company time. */
  checkIn: string | null;
  checkOut: string | null;
  /** Decimal hours, e.g. "1.5"; null without overtime. */
  overtimeHours: string | null;
  by: string;
};

export type LabourAttendanceChangeRow = {
  key: ActivityKey;
  kind: "attendance_changed" | "attendance_cleared";
  projectId: string | null;
  /** The status before the change, or the one cleared. */
  from: AttendanceLabel;
  /** Null when cleared. */
  to: AttendanceLabel | null;
  by: string;
};

export type LabourProfileRow = {
  key: ActivityKey;
  kind: "added" | "activated" | "deactivated";
  /** Added by an Excel import. */
  imported: boolean;
  by: string;
};

/**
 * One check-in entry (ADR CM-0044 §2, §3), voided or not: dated by its
 * attendance day, so a night shift's Check Out sits on the day it began,
 * and recorded at the instant it happened.
 */
export type CheckInActivityRow = {
  key: ActivityKey;
  kind: "check_in";
  action: CheckInAction;
  /** Null: checked in under no Project (ADR CM-0058). */
  projectId: string | null;
  person: { kind: CheckInPersonKind; id: string };
  /** False once retention removed the photo. */
  hasPhoto: boolean;
  location: {
    latitude: number;
    longitude: number;
    /** Metres, as the device reported it. */
    accuracyMetres: number | null;
  } | null;
  /** Against the Project's Site fence; null without a location or a fence. */
  fence: "inside" | "outside" | null;
  /** Set with `fence`; 0 inside. */
  metresOutside: number | null;
  voided: { reason: string } | null;
  /** The member who held the device. */
  by: string;
};

export type LabourActivityRow =
  | LabourMoveRow
  | LabourAttendanceRow
  | LabourAttendanceChangeRow
  | LabourProfileRow
  | CheckInActivityRow;

export type ProjectLabourMoveKind = keyof typeof PROJECT_LABOUR_ACTIVITY_RANK;

/**
 * Employees moving on or off one Project. Rows of one command that share
 * the recorded time, the actor, the date, the remark and the direction are
 * one entry (a batch, ADR CM-0038 §1).
 */
export type ProjectLabourMoveRow = {
  key: ActivityKey;
  kind: ProjectLabourMoveKind;
  /** Where they came from (transferred in) or went (transferred out). */
  otherProjectId: string | null;
  employeeIds: string[];
  remark: string | null;
  by: string;
};

export type ProjectActivityWindow = {
  workspaceId: string;
  projectId: string;
  before: ActivityKey | null;
  limit: number;
  from: CalendarDate | null;
  to: CalendarDate | null;
};

/** Whose check-in entries the Project feed reads. */
export type ProjectCheckInWindow = ProjectActivityWindow & {
  kinds: readonly CheckInPersonKind[];
};

/** The Feed: every Project the viewer may open at once (ADR CM-0080). */
export type CompanyActivityWindow = {
  workspaceId: string;
  before: ActivityKey | null;
  limit: number;
  /** Only entries about this Project. */
  projectId: string | null;
  /** The Projects the viewer may open; null for every Project (the Owner). */
  visibleProjectIds: readonly string[] | null;
  /** Effective dates, inclusive. */
  from: CalendarDate | null;
  to: CalendarDate | null;
};

export type CompanyCheckInWindow = CompanyActivityWindow & {
  /** Entries under no Project too (ADR CM-0058). */
  noProject: boolean;
};

/**
 * Employees moving on, off or between Projects, seen from no one Project:
 * added has no `fromProjectId`, removed no `toProjectId`, a transfer both.
 * Batches are grouped as in `ProjectLabourMoveRow`.
 */
export type CompanyLabourMoveRow = {
  key: ActivityKey;
  kind: "employee_added" | "employee_removed" | "employee_transferred";
  fromProjectId: string | null;
  toProjectId: string | null;
  employeeIds: string[];
  remark: string | null;
  by: string;
};

/** A person a check-in entry names, as the Project feed shows them. */
export type ActivityCheckInPerson = {
  name: string;
  /** An Employee's Role name, or "Vendor". */
  role: string | null;
  deleted: boolean;
  /** An Employee's sign-in, or null without one. */
  userId: string | null;
};

/** Who checked in on one day, by their first Check In of it. */
export type CheckedInPerson = {
  person: { kind: CheckInPersonKind; id: string };
  at: Date;
};

export type ActivityEmployee = {
  id: string;
  name: string;
  employeeCode: string | null;
  /** The Role's name; null once the Role was deleted. */
  role: string | null;
  deleted: boolean;
  /** Their sign-in, or null without one. */
  userId: string | null;
};

export type LabourActivitySource = {
  /** The live Employee, or null. */
  find(workspaceId: string, employeeId: string): Promise<{ id: string } | null>;
  moves(window: LabourActivityWindow): Promise<LabourMoveRow[]>;
  attendance(window: LabourActivityWindow): Promise<LabourAttendanceRow[]>;
  /**
   * Changed and cleared days from the attendance rows' audit events, for
   * attendance dates on or after `since` (the oldest date the page can
   * reach; null for no bound).
   */
  attendanceChanges(
    window: LabourActivityWindow & { since: CalendarDate | null },
  ): Promise<LabourAttendanceChangeRow[]>;
  /** Added (or imported), marked inactive and active; `timeZone` dates the last two. */
  profile(
    window: LabourActivityWindow & { timeZone: string },
  ): Promise<LabourProfileRow[]>;
  /**
   * One person's check-in entries on `visibleProjectIds`, which the
   * composition sets to the Projects where the viewer has Attendance Read
   * (ADR CM-0044 §4), and with `noProject` those under no Project.
   */
  checkIns(window: PersonCheckInWindow): Promise<CheckInActivityRow[]>;
  /** The live Vendor, or null. */
  vendor(workspaceId: string, vendorId: string): Promise<{ id: string } | null>;
  /**
   * Every Project the Vendor was added to and removed from, oldest first,
   * from its `vendor.*` audit events (ADR CM-0044 §7).
   */
  vendorProjectChanges(
    workspaceId: string,
    vendorId: string,
  ): Promise<VendorProjectChange[]>;
  projectMoves(window: ProjectActivityWindow): Promise<ProjectLabourMoveRow[]>;
  /** Everyone's check-in entries on the Project, of these kinds of people. */
  projectCheckIns(window: ProjectCheckInWindow): Promise<CheckInActivityRow[]>;
  /** The Feed's Project moves; a transfer shows when either Project is visible. */
  companyMoves(window: CompanyActivityWindow): Promise<CompanyLabourMoveRow[]>;
  /** The Feed's check-in entries, Employees' and Vendors'. */
  companyCheckIns(window: CompanyCheckInWindow): Promise<CheckInActivityRow[]>;
  /**
   * Who checked in on the day at the places `companyCheckIns` reads, once
   * each, the latest first; a voided entry does not count.
   */
  checkedInOn(
    places: Pick<
      CompanyCheckInWindow,
      "workspaceId" | "projectId" | "visibleProjectIds" | "noProject"
    >,
    date: CalendarDate,
  ): Promise<CheckedInPerson[]>;
  /** The people check-in entries name, by `kind:id`, deleted ones too. */
  checkInPeople(
    workspaceId: string,
    people: readonly { kind: CheckInPersonKind; id: string }[],
  ): Promise<Map<string, ActivityCheckInPerson>>;
  /** Employees by id, deleted ones included, with their Role's name. */
  employees(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, ActivityEmployee>>;
};
