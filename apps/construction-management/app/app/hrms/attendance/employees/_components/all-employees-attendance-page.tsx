"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { CalendarRange, ClipboardCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { buttonVariants } from "@repo/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import {
  AttendanceDayPicker,
  localToday,
} from "@/app/app/_components/attendance/attendance-day";
import { EmployeeMarkingSheetSkeleton } from "@/app/app/_components/attendance/attendance-skeletons";
import {
  EmployeeMarkingSheet,
  NO_FILTERS,
} from "@/app/app/_components/attendance/employee-marking-sheet";
import { EmployeeMonthGrid } from "@/app/app/_components/attendance/employee-month-grid";
import { companyMarkingSheet } from "@/app/app/_components/attendance/employee-sheet-form";
import { AttendanceRead } from "@/app/app/hrms/_components/attendance-parts";
import {
  HrmsAccessBoundary,
  HrmsEmpty,
  HrmsPage,
} from "@/app/app/hrms/_components/hrms-parts";
import {
  companySheetQuery,
  useClearCompanyDay,
  useMarkCompanyDay,
} from "@/src/queries/labour-attendance";

const WHAT = "every Employee's attendance";

function Sheet({
  date,
  onSaved,
}: {
  date: string;
  onSaved: (message: string) => void;
}) {
  const { data } = useSuspenseQuery(companySheetQuery(date));
  const mark = useMarkCompanyDay();
  const clear = useClearCompanyDay();
  const [filters, setFilters] = useState(NO_FILTERS);
  if (data.employees.length === 0)
    return (
      <HrmsEmpty
        icon={UsersThreeIcon}
        tone="violet"
        title="No Employees on this day"
        description="Every active Employee you may see appears here from their joining date, on a Project or not."
        action={
          <Link href="/app/staff/employees/new" className={buttonVariants()}>
            <UserPlus aria-hidden="true" />
            Add Employee
          </Link>
        }
      />
    );
  const sheet = companyMarkingSheet(data);
  // A new version of the sheet (after a save) starts a fresh form.
  const version = sheet.employees
    .map((row) => `${row.key}:${row.attendance?.updatedAt ?? ""}`)
    .join("|");
  return (
    <EmployeeMarkingSheet
      key={`${date}#${version}`}
      api={{
        mark: {
          isPending: mark.isPending,
          mutate: (groups, { onSuccess, onError }) => {
            mark.mutate(
              { date, groups },
              {
                onSuccess: ({ saved }) => {
                  onSuccess(saved);
                },
                onError,
              },
            );
          },
        },
        clear: {
          isPending: clear.isPending,
          mutate: (groups, callbacks) => {
            clear.mutate({ date, groups }, callbacks);
          },
        },
      }}
      date={date}
      sheet={sheet}
      filters={filters}
      onFiltersChange={setFilters}
      onSaved={onSaved}
    />
  );
}

function MarkTab({ initialDate }: { initialDate: string }) {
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
          <Sheet date={shownDate} onSaved={setMessage} />
        </AttendanceRead>
      </div>
    </div>
  );
}

/**
 * Employee Attendance (ADR CM-0057): every Employee's day on one sheet, at
 * each of their Projects or under none, and their month. The same days as a
 * Project's Attendance, not HRMS check-ins. Menu `labour.attendance`.
 */
export function AllEmployeesAttendancePage({
  initialDate,
}: {
  /** Defaults to today on this device. */
  initialDate?: string;
}) {
  const start = initialDate ?? localToday();
  return (
    <HrmsPage
      wide
      title="Employee Attendance"
      description="Every Employee's day and month, at every Project or none. Marking a day adds its wage to what they are owed."
    >
      <Tabs defaultValue="mark" className="gap-4">
        <TabsList>
          <TabsTrigger value="mark">
            <ClipboardCheck aria-hidden="true" />
            Mark
          </TabsTrigger>
          <TabsTrigger value="month">
            <CalendarRange aria-hidden="true" />
            Month
          </TabsTrigger>
        </TabsList>
        <TabsContent value="mark">
          <MarkTab initialDate={start} />
        </TabsContent>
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
