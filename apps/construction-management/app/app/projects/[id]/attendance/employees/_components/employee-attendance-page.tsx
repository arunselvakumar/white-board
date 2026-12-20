"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarRange, ClipboardCheck, ListChecks } from "lucide-react";
import { UsersThreeIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Suspense, useDeferredValue, useState } from "react";
import { buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import { pageHref } from "@/lib/page-href";
import type { RecordActions } from "@/lib/record-actions";
import {
  employeeSheetQuery,
  useClearEmployeeDay,
  useMarkEmployeeDay,
} from "@/src/queries/labour-attendance";

import { AttendanceDayPicker } from "@/app/app/_components/attendance/attendance-day";
import { localToday } from "@/app/app/_components/attendance/attendance-period";
import {
  EmployeeMarkingSheet,
  NO_FILTERS,
} from "@/app/app/_components/attendance/employee-marking-sheet";
import { EmployeeMonthGrid } from "@/app/app/_components/attendance/employee-month-grid";
import { projectMarkingSheet } from "@/app/app/_components/attendance/employee-sheet-form";
import { EmployeeRecordedList } from "./employee-recorded-list";
import { EmployeeMarkingSheetSkeleton } from "@/app/app/_components/attendance/attendance-skeletons";

function NoEmployees({ projectId }: { projectId: string }) {
  return (
    <EmptyState
      className="bg-card border"
      icon={UsersThreeIcon}
      tone="violet"
      title="No Employees on this Project"
      description="Add Employees to this Project on its Teams page, or transfer them here, to mark their attendance."
      actions={
        <Link
          href={pageHref("/app/projects/[id]/teams", { id: projectId })}
          className={buttonVariants()}
        >
          Go to Teams
        </Link>
      }
    />
  );
}

function Sheet({
  projectId,
  actions,
  date,
  onSaved,
}: {
  projectId: string;
  actions: RecordActions;
  date: string;
  onSaved: (message: string) => void;
}) {
  const { data } = useSuspenseQuery(employeeSheetQuery(projectId, date));
  const mark = useMarkEmployeeDay();
  const clear = useClearEmployeeDay();
  const [filters, setFilters] = useState(NO_FILTERS);
  if (data.employees.length === 0) return <NoEmployees projectId={projectId} />;
  // A new version of the sheet (after a save) starts a fresh form.
  const version = data.employees
    .map((row) => `${row.employeeId}:${row.attendance?.updatedAt ?? ""}`)
    .join("|");
  return (
    <EmployeeMarkingSheet
      key={`${date}#${version}`}
      api={{
        // A Project's sheet has one place, so one group.
        mark: {
          isPending: mark.isPending,
          mutate: ([group], { onSuccess, onError }) => {
            if (group == null) return;
            mark.mutate(
              { ...group, projectId, date },
              {
                onSuccess: (saved) => {
                  onSuccess(saved.items.length);
                },
                onError,
              },
            );
          },
        },
        clear: {
          isPending: clear.isPending,
          mutate: ([group], callbacks) => {
            if (group != null)
              clear.mutate({ ...group, projectId, date }, callbacks);
          },
        },
      }}
      date={date}
      sheet={projectMarkingSheet(data, actions)}
      filters={filters}
      onFiltersChange={setFilters}
      onSaved={onSaved}
    />
  );
}

function MarkTab({
  projectId,
  actions,
  initialDate,
}: {
  projectId: string;
  actions: RecordActions;
  initialDate: string;
}) {
  const [date, setDate] = useState(initialDate);
  // The last day's sheet stays on screen, dimmed, while the next one loads.
  const shownDate = useDeferredValue(date);
  const [message, setMessage] = useState<string>();
  return (
    <div className="space-y-4">
      <AttendanceDayPicker
        id="employee-attendance-date"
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
        <Suspense fallback={<EmployeeMarkingSheetSkeleton />}>
          <Sheet
            projectId={projectId}
            actions={actions}
            date={shownDate}
            onSaved={setMessage}
          />
        </Suspense>
      </div>
    </div>
  );
}

/**
 * Employee attendance for a Project: mark a day (Mark), the recorded days
 * with filters (Recorded), and the Employee × day month grid (Month). A
 * viewer who can't mark reads the same day under Day.
 */
export function EmployeeAttendancePage({
  projectId,
  actions,
  initialDate,
  initialView = "mark",
}: {
  projectId: string;
  /** On Attendance (`labour.attendance`) of this Project. */
  actions: RecordActions;
  /** Defaults to today on this device. */
  initialDate?: string;
  initialView?: "mark" | "recorded" | "month";
}) {
  const start = initialDate ?? localToday();
  return (
    <Tabs defaultValue={initialView} className="gap-4">
      <TabsList>
        <TabsTrigger value="mark">
          <ClipboardCheck aria-hidden="true" />
          {actions.create || actions.update ? "Mark" : "Day"}
        </TabsTrigger>
        <TabsTrigger value="recorded">
          <ListChecks aria-hidden="true" />
          Recorded
        </TabsTrigger>
        <TabsTrigger value="month">
          <CalendarRange aria-hidden="true" />
          Month
        </TabsTrigger>
      </TabsList>
      <TabsContent value="mark">
        <MarkTab projectId={projectId} actions={actions} initialDate={start} />
      </TabsContent>
      <TabsContent value="recorded">
        <EmployeeRecordedList
          projectId={projectId}
          canUpdate={actions.update}
          initialFrom={`${start.slice(0, 7)}-01`}
          initialTo={start}
        />
      </TabsContent>
      <TabsContent value="month">
        <EmployeeMonthGrid
          projectId={projectId}
          initialMonth={start.slice(0, 7)}
        />
      </TabsContent>
    </Tabs>
  );
}
