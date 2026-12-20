"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Timer,
} from "lucide-react";
import { StorefrontIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Suspense, useDeferredValue, useState } from "react";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import { formatPaise } from "@/components/money/money-input";
import type { RecordActions } from "@/lib/record-actions";
import { VENDORS_PATH } from "@/lib/staff-nav";
import { vendorAttendanceDayQuery } from "@/src/queries/vendor-attendance";

import { VendorDayCard, type VendorAccess } from "./vendor-day-card";
import { VendorMonthView } from "./vendor-month-view";
import { VendorOvertimeView } from "./vendor-overtime-view";
import { VendorDayGridSkeleton } from "@/app/app/_components/attendance/attendance-skeletons";

/** Today on this device, `YYYY-MM-DD`. */
export function localToday(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function shiftDate(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

function NoVendors() {
  return (
    <EmptyState
      className="bg-card border"
      icon={StorefrontIcon}
      tone="orange"
      title="No vendors on this Project"
      description="Assign a vendor to this Project in Human Resources → Vendors, with a rate card of shifts and Labour Category rates, to record its headcount."
      actions={
        <Link href={VENDORS_PATH} className={buttonVariants()}>
          Go to Vendors
        </Link>
      }
    />
  );
}

function DayGrid({
  projectId,
  actions,
  vendor,
  date,
}: {
  projectId: string;
  actions: RecordActions;
  vendor: VendorAccess;
  date: string;
}) {
  const { data } = useSuspenseQuery(vendorAttendanceDayQuery(projectId, date));
  // The previous day, for "Copy yesterday"; the grid does not wait for it.
  const yesterday = useQuery(
    vendorAttendanceDayQuery(projectId, shiftDate(date, -1)),
  );
  if (data.vendors.length === 0) return <NoVendors />;
  const previous = new Map(
    (yesterday.data?.vendors ?? []).map((row) => [
      row.vendorId,
      row.attendance,
    ]),
  );
  return (
    <div className="space-y-4">
      {data.totalPay == null ? null : (
        <p className="text-muted-foreground text-sm">
          All vendors this day:{" "}
          <span className="text-foreground font-semibold tabular-nums">
            {formatPaise(data.totalPay)}
          </span>
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {data.vendors.map((row) => (
          <VendorDayCard
            key={`${row.vendorId}:${date}`}
            projectId={projectId}
            actions={actions}
            vendor={vendor}
            date={date}
            row={row}
            yesterday={previous.get(row.vendorId) ?? null}
          />
        ))}
      </div>
    </div>
  );
}

function DayTab({
  projectId,
  actions,
  vendor,
  initialDate,
}: {
  projectId: string;
  actions: RecordActions;
  vendor: VendorAccess;
  initialDate: string;
}) {
  const [date, setDate] = useState(initialDate);
  // The last day's cards stay on screen, dimmed, while the next day loads.
  const shownDate = useDeferredValue(date);
  const today = localToday();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="vendor-attendance-date">Date</Label>
          <Input
            id="vendor-attendance-date"
            type="date"
            className="h-10 w-44"
            value={date}
            max={today}
            onChange={(event) => {
              if (event.target.value.length > 0) setDate(event.target.value);
            }}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10"
          aria-label="Previous day"
          onClick={() => {
            setDate((value) => shiftDate(value, -1));
          }}
        >
          <ChevronLeft />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => {
            setDate((value) => shiftDate(value, 1));
          }}
        >
          <ChevronRight />
        </Button>
      </div>
      <div
        className={cn(shownDate !== date && "opacity-60 transition-opacity")}
      >
        <Suspense fallback={<VendorDayGridSkeleton />}>
          <DayGrid
            projectId={projectId}
            actions={actions}
            vendor={vendor}
            date={shownDate}
          />
        </Suspense>
      </div>
    </div>
  );
}

/**
 * Vendor attendance for a Project: mark a day per vendor (Day),
 * the vendor × day month matrix (Month), and overtime lines (Overtime).
 */
export function VendorAttendancePage({
  projectId,
  actions,
  vendor,
  initialDate,
  initialView = "day",
}: {
  projectId: string;
  /** On Attendance (`labour.attendance`) of this Project. */
  actions: RecordActions;
  vendor: VendorAccess;
  /** Defaults to today on this device. */
  initialDate?: string;
  initialView?: "day" | "month" | "overtime";
}) {
  const start = initialDate ?? localToday();
  return (
    <Tabs defaultValue={initialView} className="gap-4">
      <TabsList>
        <TabsTrigger value="day">
          <CalendarDays aria-hidden="true" />
          Day
        </TabsTrigger>
        <TabsTrigger value="month">
          <CalendarRange aria-hidden="true" />
          Month
        </TabsTrigger>
        <TabsTrigger value="overtime">
          <Timer aria-hidden="true" />
          Overtime
        </TabsTrigger>
      </TabsList>
      <TabsContent value="day">
        <DayTab
          projectId={projectId}
          actions={actions}
          vendor={vendor}
          initialDate={start}
        />
      </TabsContent>
      <TabsContent value="month">
        <VendorMonthView
          projectId={projectId}
          initialMonth={start.slice(0, 7)}
        />
      </TabsContent>
      <TabsContent value="overtime">
        <VendorOvertimeView
          projectId={projectId}
          initialFrom={`${start.slice(0, 7)}-01`}
          initialTo={start}
        />
      </TabsContent>
    </Tabs>
  );
}
