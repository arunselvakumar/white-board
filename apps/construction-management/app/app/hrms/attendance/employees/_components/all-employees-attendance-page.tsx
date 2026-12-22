"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { UsersThreeIcon } from "@phosphor-icons/react/ssr";
import {
  CalendarRange,
  ClipboardCheck,
  TableProperties,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import {
  createParser,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
  useQueryStates,
} from "nuqs";
import { useCallback, useDeferredValue, useState } from "react";
import { buttonVariants } from "@repo/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import {
  parseAsCalendarDate,
  parseAsUuid,
} from "@/app/app/_components/activity/activity-search-params";
import { AttendanceDayPicker } from "@/app/app/_components/attendance/attendance-day";
import {
  ATTENDANCE_PERIODS,
  localToday,
} from "@/app/app/_components/attendance/attendance-period";
import { EmployeeMarkingSheetSkeleton } from "@/app/app/_components/attendance/attendance-skeletons";
import { useCompanyMarkingApi } from "@/app/app/_components/attendance/employee-marking-parts";
import {
  EmployeeMarkingSheet,
  NO_FILTERS,
} from "@/app/app/_components/attendance/employee-marking-sheet";
import { EmployeeMonthGrid } from "@/app/app/_components/attendance/employee-month-grid";
import { companyMarkingSheet } from "@/app/app/_components/attendance/employee-sheet-form";
import { CheckInCaptureScreen } from "@/app/app/_components/check-in/check-in-capture-screen";
import { AttendanceRead } from "@/app/app/hrms/_components/attendance-parts";
import {
  HrmsAccessBoundary,
  HrmsEmpty,
  HrmsPage,
} from "@/app/app/hrms/_components/hrms-parts";
import type { RecordActions } from "@/lib/record-actions";
import {
  companySheetQuery,
  type AttendanceRegisterRow,
} from "@/src/queries/labour-attendance";

import { AttendanceList, AttendanceListSkeleton } from "./attendance-list";
import { EmployeeDayPanel } from "./employee-day-panel";

const WHAT = "every Employee's attendance";

const VIEWS = ["list", "mark", "month"] as const;

/** An id, or "none" (no Department, no Project); anything else is no filter. */
const parseAsIdOrNone = createParser({
  parse: (value) => (value === "none" ? value : parseAsUuid.parse(value)),
  serialize: (value: string) => value,
});

/** The list's filters in the address, so Back and a reload keep them. */
const LIST_SEARCH = {
  period: parseAsStringLiteral(ATTENDANCE_PERIODS).withDefault("today"),
  from: parseAsCalendarDate,
  to: parseAsCalendarDate,
  status: parseAsStringLiteral([
    "not_marked",
    "present",
    "half_day",
    "absent",
    "on_leave",
    "holiday",
  ] as const),
  department: parseAsIdOrNone,
  project: parseAsIdOrNone,
  q: parseAsString.withDefault(""),
};

/** Whose photo is being taken: their id, and the Project unless on none. */
const PHOTO_OF = { photo: parseAsUuid, at: parseAsUuid };

/** What the viewer's Role allows on this page. */
type Access = {
  /** On Attendance (`labour.attendance`). */
  actions: RecordActions;
  /** Create on Employees: the empty states offer to add one. */
  canAddEmployee: boolean;
};

function ListTab({ actions, canAddEmployee }: Access) {
  const [search, setSearch] = useQueryStates(LIST_SEARCH);
  const [photoOf, setPhotoOf] = useQueryStates(PHOTO_OF);
  const [row, setRow] = useState<AttendanceRegisterRow | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string>();
  const closeCamera = useCallback(() => {
    void setPhotoOf(null, { history: "replace" });
  }, [setPhotoOf]);
  return (
    <>
      <AttendanceRead what={WHAT} fallback={<AttendanceListSkeleton />}>
        <AttendanceList
          canTake={actions.create}
          canAddEmployee={canAddEmployee}
          search={search}
          onSearchChange={(patch) => {
            void setSearch(patch);
          }}
          onOpen={(next) => {
            setMessage(undefined);
            setRow(next);
            setOpen(true);
          }}
          message={message}
        />
      </AttendanceRead>
      <EmployeeDayPanel
        actions={actions}
        row={row}
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        onTakePhoto={({ employeeId, project }) => {
          setOpen(false);
          // In the history, so the phone's Back closes the camera.
          void setPhotoOf(
            { photo: employeeId, at: project?.id ?? null },
            { history: "push" },
          );
        }}
        onSaved={(saved) => {
          setOpen(false);
          setMessage(saved);
        }}
      />
      {photoOf.photo == null ? null : (
        <CheckInCaptureScreen
          projectId={photoOf.at}
          kind="employee"
          personId={photoOf.photo}
          backTo="list"
          onBack={closeCamera}
          onDone={closeCamera}
        />
      )}
    </>
  );
}

function Sheet({
  actions,
  canAddEmployee,
  date,
  onSaved,
}: Access & {
  date: string;
  onSaved: (message: string) => void;
}) {
  const { data } = useSuspenseQuery(companySheetQuery(date));
  const api = useCompanyMarkingApi(date);
  const [filters, setFilters] = useState(NO_FILTERS);
  if (data.employees.length === 0)
    return (
      <HrmsEmpty
        icon={UsersThreeIcon}
        tone="violet"
        title="No Employees on this day"
        description="Every active Employee you may see appears here from their joining date, on a Project or not."
        action={
          canAddEmployee ? (
            <Link href="/app/staff/employees/new" className={buttonVariants()}>
              <UserPlus aria-hidden="true" />
              Add Employee
            </Link>
          ) : undefined
        }
      />
    );
  const sheet = companyMarkingSheet(data, actions);
  // A new version of the sheet (after a save) starts a fresh form.
  const version = sheet.employees
    .map((row) => `${row.key}:${row.attendance?.updatedAt ?? ""}`)
    .join("|");
  return (
    <EmployeeMarkingSheet
      key={`${date}#${version}`}
      api={api}
      date={date}
      sheet={sheet}
      filters={filters}
      onFiltersChange={setFilters}
      onSaved={onSaved}
    />
  );
}

function MarkTab({ initialDate, ...access }: Access & { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  // The last day's sheet stays on screen, dimmed, while the next one loads.
  const shownDate = useDeferredValue(date);
  const [message, setMessage] = useState<string>();
  return (
    <div className="space-y-4">
      <AttendanceDayPicker
        id="all-employees-attendance-date"
        date={date}
        message={message}
        onChange={(next) => {
          setDate(next);
          setMessage(undefined);
        }}
      />
      <div
        className={cn(shownDate !== date && "opacity-60 transition-opacity")}
      >
        <AttendanceRead what={WHAT} fallback={<EmployeeMarkingSheetSkeleton />}>
          <Sheet {...access} date={shownDate} onSaved={setMessage} />
        </AttendanceRead>
      </div>
    </div>
  );
}

/**
 * Employee Attendance (ADR CM-0057, CM-0058): every Employee's day as a
 * list, where a row is opened to take their attendance with a photo or by
 * hand; the sheet that marks many at once; and the month. At each of their
 * Projects or under none. The same days as a Project's Attendance, not HRMS
 * check-ins. Who can't mark gets the list, read-only, and the month. Menu
 * `labour.attendance`, with Read on `hrms.attendance` too (ADR CM-0071).
 */
export function AllEmployeesAttendancePage({
  initialDate,
  ...access
}: Access & {
  /** Defaults to today on this device. */
  initialDate?: string;
}) {
  const start = initialDate ?? localToday();
  const { create, update, delete: remove } = access.actions;
  const canMark = create || update || remove;
  const [chosen, setView] = useQueryState(
    "view",
    parseAsStringLiteral(VIEWS).withDefault("list"),
  );
  const view = chosen === "mark" && !canMark ? "list" : chosen;
  return (
    <HrmsPage
      wide
      title="Employee Attendance"
      description={
        create
          ? "Choose an Employee to take their attendance, with a photo or by hand. A marked day adds its wage to what they are owed."
          : "Choose an Employee to see their day. A marked day adds its wage to what they are owed."
      }
    >
      <Tabs
        value={view}
        onValueChange={(next: (typeof VIEWS)[number]) => {
          void setView(next);
        }}
        className="gap-4"
      >
        <TabsList>
          <TabsTrigger value="list">
            <TableProperties aria-hidden="true" />
            List
          </TabsTrigger>
          {canMark ? (
            <TabsTrigger value="mark">
              <ClipboardCheck aria-hidden="true" />
              Mark many
            </TabsTrigger>
          ) : null}
          <TabsTrigger value="month">
            <CalendarRange aria-hidden="true" />
            Month
          </TabsTrigger>
        </TabsList>
        <TabsContent value="list">
          <ListTab {...access} />
        </TabsContent>
        {canMark ? (
          <TabsContent value="mark">
            <MarkTab {...access} initialDate={start} />
          </TabsContent>
        ) : null}
        <TabsContent value="month">
          <HrmsAccessBoundary what={WHAT}>
            <EmployeeMonthGrid
              projectId={null}
              initialMonth={start.slice(0, 7)}
            />
          </HrmsAccessBoundary>
        </TabsContent>
      </Tabs>
    </HrmsPage>
  );
}
