"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, useDeferredValue, useState } from "react";
import { UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { EmptyState } from "@repo/ui/components/empty-state";
import { cn } from "@repo/ui/lib/utils";

import { formatPaise } from "@/components/money/money-input";
import {
  employeeAttendanceMonthQuery,
  type EmployeeAttendanceMonth,
} from "@/src/queries/labour-attendance";
import {
  EMPLOYEE_MONTH_TOTALS,
  MonthGridSkeleton,
} from "./attendance-skeletons";

type Totals = EmployeeAttendanceMonth["totals"];

const MONTH_LEGEND =
  "P Present · H Half Day · A Absent · L Leave · PL Paid Leave · HO Holiday · a number under the code is overtime hours.";

/** One focusable scroll area around the wide grid. */
const SCROLL =
  "bg-card focus-visible:ring-ring/50 overflow-x-auto rounded-lg border outline-none focus-visible:ring-3 [&>[data-slot=table-container]]:overflow-visible";

const CODE_STYLE: Record<string, string> = {
  P: "text-emerald-700 dark:text-emerald-400",
  H: "text-amber-700 dark:text-amber-400",
  A: "text-destructive",
  L: "text-muted-foreground",
  PL: "text-sky-700 dark:text-sky-400",
  HO: "text-violet-700 dark:text-violet-400",
};

function money(paise: number | null): string {
  return paise == null ? "—" : formatPaise(paise);
}

function TotalsCells({ totals }: { totals: Totals }) {
  return (
    <>
      {[
        totals.present,
        totals.halfDay,
        totals.absent,
        totals.leave,
        totals.paidLeave,
        totals.holiday,
      ].map((value, index) => (
        <TableCell key={index} className="text-right tabular-nums">
          {value}
        </TableCell>
      ))}
      <TableCell className="text-right tabular-nums">
        {totals.overtimeHours}
      </TableCell>
      <TableCell className="text-right font-medium tabular-nums">
        {money(totals.total)}
      </TableCell>
    </>
  );
}

function Grid({
  projectId,
  month,
}: {
  projectId: string | null;
  month: string;
}) {
  const { data } = useSuspenseQuery(
    employeeAttendanceMonthQuery(projectId, month),
  );
  if (data.employees.length === 0)
    return (
      <EmptyState
        className="bg-card border"
        icon={UsersThreeIcon}
        tone="violet"
        title={
          projectId == null
            ? "No Employees in this month."
            : "No Employees on this Project in this month."
        }
      />
    );
  const counts = new Map(data.dayCounts.map((row) => [row.date, row]));
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">{MONTH_LEGEND}</p>
      <div
        role="region"
        aria-label="Employee attendance by day, scrolls sideways"
        tabIndex={0}
        className={SCROLL}
      >
        <Table aria-label="Employee attendance by day">
          <TableHeader>
            <TableRow>
              <TableHead className="bg-card sticky left-0 min-w-36">
                Employee
              </TableHead>
              {data.dates.map((date) => (
                <TableHead key={date} className="px-1 text-center tabular-nums">
                  {Number(date.slice(8))}
                </TableHead>
              ))}
              {EMPLOYEE_MONTH_TOTALS.map((total) => (
                <TableHead key={total} className="text-right">
                  {total}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.employees.map((row) => {
              const byDate = new Map(row.days.map((day) => [day.date, day]));
              return (
                <TableRow key={row.employeeId} aria-label={row.name}>
                  <TableHead
                    scope="row"
                    className="bg-card sticky left-0 font-medium"
                  >
                    {row.name}
                  </TableHead>
                  {data.dates.map((date) => {
                    const day = byDate.get(date);
                    return (
                      <TableCell
                        key={date}
                        className="px-1 text-center text-xs font-semibold whitespace-nowrap"
                        aria-label={
                          day == null
                            ? undefined
                            : `${row.name} ${date} ${day.code}`
                        }
                      >
                        {day == null ? null : (
                          <>
                            <span className={cn(CODE_STYLE[day.code])}>
                              {day.code}
                            </span>
                            {Number(day.overtimeHours) > 0 ? (
                              <span className="text-muted-foreground block font-normal">
                                {day.overtimeHours}
                              </span>
                            ) : null}
                          </>
                        )}
                      </TableCell>
                    );
                  })}
                  <TotalsCells totals={row.totals} />
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableHead
                scope="row"
                className="bg-muted sticky left-0 font-semibold"
              >
                Present
              </TableHead>
              {data.dates.map((date) => {
                const count = counts.get(date);
                return (
                  <TableCell
                    key={date}
                    className="px-1 text-center text-xs tabular-nums"
                  >
                    {count == null
                      ? ""
                      : count.present +
                        (count.halfDay > 0 ? count.halfDay / 2 : 0)}
                  </TableCell>
                );
              })}
              <TotalsCells totals={data.totals} />
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </div>
  );
}

/**
 * Employee × day codes with totals per Employee, for a Project or (with no
 * `projectId`) every Employee the viewer may see (ADR CM-0057).
 */
export function EmployeeMonthGrid({
  projectId,
  initialMonth,
}: {
  projectId: string | null;
  initialMonth: string;
}) {
  const [month, setMonth] = useState(initialMonth);
  const shownMonth = useDeferredValue(month);
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="employee-attendance-month">Month</Label>
        <Input
          id="employee-attendance-month"
          type="month"
          className="h-10 w-44"
          value={month}
          onChange={(event) => {
            if (event.target.value.length > 0) setMonth(event.target.value);
          }}
        />
      </div>
      <div
        className={cn(shownMonth !== month && "opacity-60 transition-opacity")}
      >
        <Suspense
          fallback={
            <MonthGridSkeleton
              label="Loading the month"
              month={shownMonth}
              nameHeader="Employee"
              totals={EMPLOYEE_MONTH_TOTALS}
              legend={MONTH_LEGEND}
            />
          }
        >
          <Grid projectId={projectId} month={shownMonth} />
        </Suspense>
      </div>
    </div>
  );
}
