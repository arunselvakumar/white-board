"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Camera, MapPin } from "lucide-react";
import { useState } from "react";
import { Button } from "@repo/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/components/sheet";
import { cn } from "@repo/ui/lib/utils";

import { EmployeeDayForm } from "@/app/app/_components/attendance/employee-day-form";
import {
  ClearDayDialog,
  useCompanyMarkingApi,
  type MarkingApi,
} from "@/app/app/_components/attendance/employee-marking-parts";
import {
  companyMarkingSheet,
  NO_PROJECT_NAME,
  STATUS_LABELS,
  type MarkingRow,
} from "@/app/app/_components/attendance/employee-sheet-form";
import { formatListDate } from "@/app/app/_components/attendance/attendance-period";
import { EmployeeDaySkeleton } from "@/app/app/_components/attendance/attendance-skeletons";
import { CheckInAvatar } from "@/app/app/_components/check-in/check-in-avatar";
import {
  checkInLocation,
  CheckInPhotoPreview,
  OpenInMaps,
} from "@/app/app/_components/check-in/check-in-entry-parts";
import {
  ACTION_LABELS,
  formatTime,
} from "@/app/app/_components/check-in/check-in-format";
import { VoidEntryDialog } from "@/app/app/_components/check-in/void-entry-dialog";
import { AttendanceRead } from "@/app/app/hrms/_components/attendance-parts";
import type { RecordActions } from "@/lib/record-actions";
import {
  checkInEmployeeDayQuery,
  type CheckInEmployeeDay,
  type CheckInEntry,
} from "@/src/queries/check-ins";
import {
  companySheetQuery,
  type AttendanceRegisterRow,
} from "@/src/queries/labour-attendance";

function Entry({
  entry,
  timeZone,
  onVoid,
}: {
  entry: CheckInEntry;
  timeZone: string;
  /** Left out when the viewer may not void it. */
  onVoid?: () => void;
}) {
  const label = `${ACTION_LABELS[entry.action]} ${formatTime(entry.at, timeZone)}`;
  const { voided } = entry;
  return (
    <li aria-label={label} className="flex items-center gap-3 py-2">
      <CheckInPhotoPreview
        entryId={entry.id}
        hasPhoto={entry.hasPhoto}
        label={`${entry.personName}, ${label}`}
        description={`${checkInLocation(entry)} · by ${entry.recordedBy.name}`}
        className="size-14"
      />
      <div className="min-w-0 flex-1 text-sm">
        <p
          className={cn(
            "font-medium",
            voided != null && "text-muted-foreground line-through",
          )}
        >
          {label}
        </p>
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden="true" className="size-3" />
            {checkInLocation(entry)}
          </span>
          {entry.location == null ? null : (
            <OpenInMaps location={entry.location} />
          )}
        </p>
        <p className="text-muted-foreground text-xs">
          {voided == null
            ? `Recorded by ${entry.recordedBy.name}`
            : `Voided by ${voided.by.name}: ${voided.reason}`}
        </p>
      </div>
      {onVoid == null || voided != null ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Void ${label}`}
          onClick={onVoid}
        >
          Void
        </Button>
      )}
    </li>
  );
}

/** Check In or Check Out with the camera, and the day's entries. */
function WithPhoto({
  projectId,
  day,
  onTakePhoto,
}: {
  projectId: string | null;
  day: CheckInEmployeeDay;
  onTakePhoto: () => void;
}) {
  const [voiding, setVoiding] = useState<CheckInEntry | null>(null);
  const next = day.canCheckIn ? day.next : null;
  if (next == null && day.entries.length === 0) return null;
  return (
    <section aria-labelledby="day-with-photo" className="space-y-3">
      <div>
        <h3 id="day-with-photo" className="font-semibold">
          With a photo
        </h3>
        <p className="text-muted-foreground text-sm">
          {next == null
            ? "Photos taken that day."
            : "Takes their photo now, with the time and this device's location."}
        </p>
      </div>
      {next == null ? null : (
        <Button
          type="button"
          size="lg"
          className="h-12 w-full"
          onClick={onTakePhoto}
        >
          <Camera aria-hidden="true" />
          {ACTION_LABELS[next]} with a photo
        </Button>
      )}
      {day.entries.length === 0 ? null : (
        <ol aria-label="Entries" className="divide-y">
          {day.entries.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              timeZone={day.timeZone}
              onVoid={
                day.canVoidEmployee
                  ? () => {
                      setVoiding(entry);
                    }
                  : undefined
              }
            />
          ))}
        </ol>
      )}
      <VoidEntryDialog
        projectId={projectId}
        entry={voiding}
        timeZone={day.timeZone}
        onClose={() => {
          setVoiding(null);
        }}
        onVoided={() => {
          setVoiding(null);
        }}
      />
    </section>
  );
}

/** Why the day can only be read. */
function readOnlyText(own: MarkingRow): string {
  const status =
    own.attendance == null
      ? "Not marked"
      : STATUS_LABELS[own.attendance.status];
  if (own.heldByRole)
    return `${status}. Your Role can view this day but not change it.`;
  return `${status}. ${own.isActive ? "They are no longer on this Project" : "They are inactive"}, so the day can only be read.`;
}

/** Clear day alone, for a Role that may clear a saved day but not change it. */
function ClearOnly({
  clear,
  date,
  own,
  onSaved,
}: {
  clear: MarkingApi["clear"];
  date: string;
  own: MarkingRow;
  onSaved: (message: string) => void;
}) {
  const [clearing, setClearing] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="text-destructive h-11"
        onClick={() => {
          setClearing(true);
        }}
      >
        Clear day
      </Button>
      <ClearDayDialog
        open={clearing}
        onOpenChange={setClearing}
        clear={clear}
        date={date}
        rows={[own]}
        onCleared={() => {
          onSaved(`Cleared ${own.label}'s day.`);
        }}
      />
    </>
  );
}

function DayBody({
  actions,
  row,
  onTakePhoto,
  onSaved,
}: {
  actions: RecordActions;
  row: AttendanceRegisterRow;
  onTakePhoto: () => void;
  onSaved: (message: string) => void;
}) {
  const projectId = row.project?.id ?? null;
  const { data: day } = useSuspenseQuery(
    checkInEmployeeDayQuery(projectId, row.employeeId, row.date),
  );
  const { data } = useSuspenseQuery(companySheetQuery(row.date));
  const api = useCompanyMarkingApi(row.date);
  const sheet = companyMarkingSheet(data, actions);
  const own = sheet.employees.find(
    (item) =>
      item.employeeId === row.employeeId && item.projectId === projectId,
  );
  return (
    <div className="space-y-6 px-4 pb-6">
      <WithPhoto projectId={projectId} day={day} onTakePhoto={onTakePhoto} />
      {own == null ? (
        <p className="text-muted-foreground text-sm">
          They are no longer listed here on this day.
        </p>
      ) : (
        <section aria-labelledby="day-by-hand" className="space-y-3">
          <div>
            <h3 id="day-by-hand" className="font-semibold">
              {own.heldByRole ? "Attendance" : "By hand"}
            </h3>
            <p className="text-muted-foreground text-sm">
              {own.canMark
                ? "Choose the status, and type the times if you know them."
                : readOnlyText(own)}
            </p>
          </div>
          {own.canMark ? (
            <EmployeeDayForm
              key={own.attendance?.updatedAt ?? "new"}
              api={api}
              sheet={sheet}
              row={own}
              date={row.date}
              onSaved={onSaved}
            />
          ) : own.canClear ? (
            <ClearOnly
              clear={api.clear}
              date={row.date}
              own={own}
              onSaved={onSaved}
            />
          ) : null}
        </section>
      )}
    </div>
  );
}

/**
 * One Employee's day beside the list (ADR CM-0058): taking their attendance
 * with a photo or by hand, and the photos, places and times behind it.
 */
export function EmployeeDayPanel({
  actions,
  row,
  open,
  onClose,
  onTakePhoto,
  onSaved,
}: {
  /** On Attendance (`labour.attendance`). */
  actions: RecordActions;
  /** Kept while the panel closes. */
  row: AttendanceRegisterRow | null;
  open: boolean;
  onClose: () => void;
  onTakePhoto: (row: AttendanceRegisterRow) => void;
  onSaved: (message: string) => void;
}) {
  const date = row == null ? null : formatListDate(row.date);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {row == null ? null : (
          <>
            <SheetHeader className="flex-row items-center gap-3 pr-12">
              <CheckInAvatar name={row.name} className="size-12" />
              <div className="min-w-0">
                <SheetTitle className="text-lg">{row.name}</SheetTitle>
                <SheetDescription>
                  {[
                    row.role?.name,
                    row.department?.name,
                    row.project?.name ?? NO_PROJECT_NAME,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </SheetDescription>
                <p className="text-sm">
                  {date?.weekday}, {date?.day}
                </p>
              </div>
            </SheetHeader>
            <AttendanceRead
              what="this Employee's attendance"
              fallback={<EmployeeDaySkeleton />}
            >
              <DayBody
                actions={actions}
                row={row}
                onTakePhoto={() => {
                  onTakePhoto(row);
                }}
                onSaved={onSaved}
              />
            </AttendanceRead>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
