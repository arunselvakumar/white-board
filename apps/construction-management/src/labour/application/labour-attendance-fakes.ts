import type { CalendarDate } from "@/src/shared-kernel/calendar-date";
import { conflict, DomainError } from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";

import { dayLedgerEntries } from "../domain/labour-attendance";
import { liveEntries, reversalOf, type NewLedgerEntry } from "../domain/ledger";
import type {
  AttendanceEmployee,
  CompanyAttendanceScope,
  LabourAttendanceActor,
  LabourAttendanceBackdatedGuard,
  LabourAttendanceStore,
  LabourDayListParams,
  StoredLabourDay,
} from "./labour-attendance-handlers";

type FakeEntry = NewLedgerEntry & { id: string };

/** In-memory labour attendance with a ledger, for handler tests (no Prisma). */
export class FakeLabourAttendanceStore implements LabourAttendanceStore {
  readonly days = new Map<string, StoredLabourDay & { deleted: boolean }>();
  readonly ledger: FakeEntry[] = [];
  readonly audits: string[] = [];
  readonly people = new Map<string, AttendanceEmployee>();
  /** employeeId → history rows (date, off a Project, onto one), oldest first. */
  readonly history = new Map<
    string,
    { date: CalendarDate; off: string | null; onto: string | null }[]
  >();
  categories: { id: string; name: string }[] = [];

  constructor(private readonly todayIs: CalendarDate) {}

  add(
    employee: AttendanceEmployee,
    projectId: string,
    from: CalendarDate,
  ): void {
    this.people.set(employee.id, employee);
    this.history.set(employee.id, [{ date: from, off: null, onto: projectId }]);
  }

  /** On no Project (ADR CM-0057). */
  addWithoutProject(employee: AttendanceEmployee): void {
    this.people.set(employee.id, employee);
  }

  /** On another Project as well, from a date (ADR CM-0033). */
  alsoOn(employeeId: string, projectId: string, from: CalendarDate): void {
    this.history
      .get(employeeId)
      ?.push({ date: from, off: null, onto: projectId });
  }

  transfer(
    employeeId: string,
    fromProjectId: string,
    projectId: string,
    date: CalendarDate,
  ): void {
    this.history
      .get(employeeId)
      ?.push({ date, off: fromProjectId, onto: projectId });
  }

  balance(employeeId: string): number {
    return this.ledger
      .filter((entry) => entry.partyId === employeeId)
      .reduce((sum, entry) => sum + entry.amount, 0);
  }

  private live(): StoredLabourDay[] {
    return [...this.days.values()].filter((day) => !day.deleted);
  }

  private isOn(employeeId: string, projectId: string, date: CalendarDate) {
    let on = false;
    for (const row of this.history.get(employeeId) ?? [])
      if (row.date <= date && (row.onto === projectId || row.off === projectId))
        on = row.onto === projectId;
    return on;
  }

  today(): Promise<CalendarDate> {
    return Promise.resolve(this.todayIs);
  }

  employees(
    _workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, AttendanceEmployee>> {
    const result = new Map<string, AttendanceEmployee>();
    for (const id of ids) {
      const found = this.people.get(id);
      if (found != null) result.set(id, structuredClone(found));
    }
    return Promise.resolve(result);
  }

  onProject(
    _workspaceId: string,
    ids: readonly string[],
    projectId: string,
    date: CalendarDate,
  ): Promise<Set<string>> {
    return Promise.resolve(
      new Set(ids.filter((id) => this.isOn(id, projectId, date))),
    );
  }

  employeesOn(
    _workspaceId: string,
    projectId: string,
    date: CalendarDate,
  ): Promise<AttendanceEmployee[]> {
    return Promise.resolve(
      [...this.people.values()]
        .filter((item) => item.isActive && this.isOn(item.id, projectId, date))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  roster(
    _workspaceId: string,
    date: CalendarDate,
  ): Promise<{ employee: AttendanceEmployee; projectIds: string[] }[]> {
    return Promise.resolve(
      [...this.people.values()]
        .filter((item) => item.isActive)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((employee) => ({
          employee: structuredClone(employee),
          projectIds: [
            ...new Set(
              (this.history.get(employee.id) ?? []).flatMap(
                (row) => row.onto ?? [],
              ),
            ),
          ].filter((id) => this.isOn(employee.id, id, date)),
        })),
    );
  }

  companyDaysBetween(
    workspaceId: string,
    scope: CompanyAttendanceScope,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<StoredLabourDay[]> {
    return Promise.resolve(
      this.live()
        .filter(
          (day) =>
            day.workspaceId === workspaceId &&
            day.date >= from &&
            day.date <= to &&
            (day.projectId == null
              ? scope.noProject
              : scope.projectIds == null ||
                scope.projectIds.includes(day.projectId)),
        )
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        )
        .map((day) => structuredClone(day)),
    );
  }

  daysOf(
    workspaceId: string,
    employeeIds: readonly string[],
    projectId: string | null,
    date: CalendarDate,
  ): Promise<StoredLabourDay[]> {
    return Promise.resolve(
      this.live()
        .filter(
          (day) =>
            day.workspaceId === workspaceId &&
            employeeIds.includes(day.employeeId) &&
            day.projectId === projectId &&
            day.date === date,
        )
        .map((day) => structuredClone(day)),
    );
  }

  findById(workspaceId: string, id: string): Promise<StoredLabourDay | null> {
    const day = this.days.get(id);
    return Promise.resolve(
      day == null || day.deleted || day.workspaceId !== workspaceId
        ? null
        : structuredClone(day),
    );
  }

  daysBetween(
    workspaceId: string,
    projectId: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<StoredLabourDay[]> {
    return Promise.resolve(
      this.live()
        .filter(
          (day) =>
            day.workspaceId === workspaceId &&
            day.projectId === projectId &&
            day.date >= from &&
            day.date <= to,
        )
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        )
        .map((day) => structuredClone(day)),
    );
  }

  list(
    params: LabourDayListParams,
  ): Promise<{ items: StoredLabourDay[]; total: number; hasMore: boolean }> {
    const matches = this.live()
      .filter(
        (day) =>
          day.workspaceId === params.workspaceId &&
          day.projectId === params.projectId &&
          (params.from == null || day.date >= params.from) &&
          (params.to == null || day.date <= params.to) &&
          (params.employeeId == null || day.employeeId === params.employeeId) &&
          (params.status == null ||
            (params.status === "paid_leave"
              ? day.status === "on_leave" && day.isPaidLeave
              : day.status === params.status)),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const items = matches.slice(0, params.limit);
    return Promise.resolve({
      items: structuredClone(items),
      total: matches.length,
      hasMore: matches.length > params.limit,
    });
  }

  private post(entries: NewLedgerEntry[]): void {
    for (const entry of entries)
      if (entry.amount !== 0) this.ledger.push({ ...entry, id: newId() });
  }

  private reverse(sourceId: string): void {
    const own = this.ledger
      .filter((entry) => entry.sourceId === sourceId)
      .map((entry) => ({ ...entry, entryDate: entry.entryDate }));
    this.post(liveEntries(own).map((entry) => reversalOf(entry)));
  }

  save(input: Parameters<LabourAttendanceStore["save"]>[0]): Promise<void> {
    // Validate everything first: all or none.
    for (const write of input.writes) {
      const row = this.days.get(write.id);
      if (write.expectedUpdatedAt == null) {
        const clash = this.live().find(
          (day) =>
            day.employeeId === write.day.employeeId &&
            day.projectId === write.day.projectId &&
            day.date === write.day.date,
        );
        if (clash != null)
          throw conflict("ATTENDANCE_CHANGED", "Changed.", {
            employeeId: write.day.employeeId,
          });
      } else if (
        row == null ||
        row.deleted ||
        row.updatedAt.getTime() !== write.expectedUpdatedAt.getTime()
      )
        throw conflict("ATTENDANCE_CHANGED", "Changed.", {
          employeeId: write.day.employeeId,
        });
    }
    for (const write of input.writes) {
      const row = this.days.get(write.id);
      this.days.set(write.id, {
        ...structuredClone(write.day),
        id: write.id,
        workspaceId: input.workspaceId,
        createdAt: row?.createdAt ?? input.now,
        createdBy: row?.createdBy ?? input.by,
        updatedAt: input.now,
        updatedBy: input.by,
        deleted: false,
      });
      this.reverse(write.id);
      this.post(dayLedgerEntries(write.day, write.id));
      this.audits.push(
        input.reason === "paid_leave"
          ? "labour_attendance.paid_leave_changed"
          : row == null
            ? "labour_attendance.marked"
            : "labour_attendance.updated",
      );
    }
    return Promise.resolve();
  }

  clear(input: Parameters<LabourAttendanceStore["clear"]>[0]): Promise<void> {
    for (const { day, expectedUpdatedAt } of input.days) {
      const row = this.days.get(day.id);
      if (
        row == null ||
        row.deleted ||
        row.updatedAt.getTime() !== expectedUpdatedAt.getTime()
      )
        throw conflict("ATTENDANCE_CHANGED", "Changed.", {
          employeeId: day.employeeId,
        });
    }
    for (const { day } of input.days) {
      const row = this.days.get(day.id);
      if (row == null) continue;
      row.deleted = true;
      this.reverse(day.id);
      this.audits.push("labour_attendance.cleared");
    }
    return Promise.resolve();
  }

  employeeNames(
    _workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, { name: string; employeeCode: string | null }>> {
    const result = new Map<
      string,
      { name: string; employeeCode: string | null }
    >();
    for (const id of ids) {
      const found = this.people.get(id);
      if (found != null)
        result.set(id, { name: found.name, employeeCode: found.employeeCode });
    }
    return Promise.resolve(result);
  }

  categoryOptions(): Promise<{ id: string; name: string }[]> {
    return Promise.resolve(this.categories);
  }
}

/** Records every check; `refuse` makes a check throw like the kernel guard. */
export class FakeLabourBackdatedGuard implements LabourAttendanceBackdatedGuard {
  readonly checks: { action: "create" | "edit"; date: CalendarDate }[] = [];
  refuse: "create" | "edit" | null = null;

  assert(
    action: "create" | "edit",
    _actor: LabourAttendanceActor,
    date: CalendarDate,
  ): Promise<void> {
    this.checks.push({ action, date });
    if (this.refuse === action)
      throw new DomainError(
        action === "create"
          ? "BACKDATED_CREATE_BLOCKED"
          : "BACKDATED_EDIT_BLOCKED",
        "Too old.",
        { kind: "forbidden" },
      );
    return Promise.resolve();
  }
}

/**
 * A directory over a fixed id → name table (Projects, categories, Roles).
 * A Role found here has no Department and is not the Owner Role.
 */
export function fakeDirectory(names: Record<string, string>) {
  return {
    find: (_workspaceId: string, ids: readonly string[]) =>
      Promise.resolve(
        new Map(
          ids
            .filter((id) => names[id] != null)
            .map((id) => [
              id,
              {
                id,
                name: names[id] ?? "",
                disabled: false,
                department: null,
                isOwner: false,
              },
            ]),
        ),
      ),
  };
}
