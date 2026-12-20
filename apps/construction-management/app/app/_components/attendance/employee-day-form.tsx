"use client";

import { useState } from "react";
import { useWatch } from "react-hook-form";
import { Button } from "@repo/ui/components/button";
import { Switch } from "@repo/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";

import { FormAlert } from "@/components/auth/form-alert";
import { formatPaise } from "@/components/money/money-input";
import { QueryHttpError } from "@/src/queries/http";
import type { AttendanceStatus } from "@/src/queries/labour-attendance";

import {
  ClearDayDialog,
  OvertimeLines,
  sheetRowErrors,
  SimpleSelect,
  timesFieldOf,
  useSheetForm,
  type MarkingApi,
  type RowError,
} from "./employee-marking-parts";
import {
  isRowDirty,
  isTimedStatus,
  markGroups,
  NO_SHIFT,
  previewEarned,
  SHIFT_OPTIONS,
  STATUS_OPTIONS,
  withStatus,
  withTimes,
  type MarkingRow,
  type MarkingSheet,
} from "./employee-sheet-form";
import { RowTimes } from "./employee-times";

/**
 * One Employee's day by hand (ADR CM-0058): the marking sheet's row as a
 * form of its own, with the same rules, save and Clear day. Give it a new
 * `key` when the saved day changes, so it starts from what is saved.
 */
export function EmployeeDayForm({
  api: { mark, clear },
  sheet,
  row,
  date,
  onSaved,
}: {
  api: MarkingApi;
  sheet: MarkingSheet;
  row: MarkingRow;
  date: string;
  onSaved: (message: string) => void;
}) {
  const own = { ...sheet, employees: [row] };
  const { form, handleSubmit, getValues } = useSheetForm(own);
  const draft = useWatch({ control: form.control, name: "rows.0" });
  const [error, setError] = useState<RowError>();
  const [clearing, setClearing] = useState(false);
  const financial = sheet.totals.earned != null;
  const preview = financial ? previewEarned(row, draft, date) : null;
  const timed = isTimedStatus(draft.status);
  const onField = error?.field != null && timed;
  const shifts = [
    { value: NO_SHIFT, label: "No shift" },
    ...SHIFT_OPTIONS.map((shift) => ({ value: shift, label: shift })),
  ];
  if (draft.shift !== "" && !shifts.some((item) => item.value === draft.shift))
    shifts.push({ value: draft.shift, label: draft.shift });

  const submit = handleSubmit(
    (values) => {
      setError(undefined);
      mark.mutate(markGroups(own, values), {
        onSuccess: () => {
          onSaved(`Saved ${row.label}'s attendance.`);
        },
        onError: (failure) => {
          setError(
            failure instanceof QueryHttpError
              ? {
                  message: failure.message,
                  field: timesFieldOf(failure.details),
                }
              : { message: "Something went wrong. Please try again." },
          );
        },
      });
    },
    (errors) => {
      setError(sheetRowErrors(getValues(), errors)[row.key]);
    },
  );

  return (
    <form
      aria-label={`${row.label} by hand`}
      className="space-y-4"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <ToggleGroup
        aria-label={`${row.label} status`}
        variant="outline"
        spacing={0}
        className="w-full"
        value={draft.status === "" ? [] : [draft.status]}
        onValueChange={(value: string[]) => {
          const next = value[0] as AttendanceStatus | undefined;
          if (next != null)
            form.apply(0, (current) => withStatus(row, current, next));
        }}
      >
        {STATUS_OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={`${row.label} ${option.label}`}
            className="data-[pressed]:bg-primary data-[pressed]:text-primary-foreground h-11 flex-1 px-1 text-xs sm:text-sm"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {row.isWeeklyHoliday ? (
        <p className="text-muted-foreground text-sm">
          This is their weekly holiday.
        </p>
      ) : null}
      {timed ? (
        <RowTimes
          row={row}
          draft={draft}
          serverError={
            error?.field == null
              ? undefined
              : { field: error.field, message: error.message }
          }
          onChange={(patch) => {
            form.apply(0, (current) => withTimes(row, current, patch));
          }}
        />
      ) : null}
      {draft.status === "on_leave" ? (
        <label className="flex items-center gap-3 text-sm">
          <Switch
            aria-label={`${row.label} paid leave`}
            checked={draft.isPaidLeave}
            onCheckedChange={(on) => {
              form.setValue("rows.0.isPaidLeave", on, { shouldDirty: true });
            }}
          />
          Paid Leave
        </label>
      ) : null}
      {draft.status === "" || draft.status === "absent" ? null : (
        <>
          <SimpleSelect
            label={`${row.label} shift`}
            value={draft.shift === "" ? NO_SHIFT : draft.shift}
            items={shifts}
            onChange={(value) => {
              form.setValue("rows.0.shift", value === NO_SHIFT ? "" : value, {
                shouldDirty: true,
              });
            }}
          />
          <OvertimeLines
            index={0}
            row={row}
            sheet={sheet}
            form={form}
            financial={financial}
          />
        </>
      )}
      {preview == null ? null : (
        <p className="text-sm">
          Earns{" "}
          <span className="font-medium tabular-nums">
            {formatPaise(preview)}
          </span>
        </p>
      )}
      <FormAlert message={onField ? undefined : error?.message} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          className="h-11 min-w-32"
          disabled={mark.isPending || !isRowDirty(row, draft)}
        >
          {mark.isPending ? "Saving…" : "Save"}
        </Button>
        {row.attendance == null ? null : (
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
        )}
      </div>
      <ClearDayDialog
        open={clearing}
        onOpenChange={setClearing}
        clear={clear}
        date={date}
        rows={[row]}
        onCleared={() => {
          onSaved(`Cleared ${row.label}'s day.`);
        }}
      />
    </form>
  );
}
