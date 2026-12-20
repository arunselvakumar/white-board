"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormSetValue,
} from "react-hook-form";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { cn } from "@repo/ui/lib/utils";

import { FormAlert } from "@/components/auth/form-alert";
import { MoneyInput } from "@/components/money/money-input";
import { QueryHttpError } from "@/src/queries/http";
import {
  useClearCompanyDay,
  useMarkCompanyDay,
  type ClearCompanyDayInput,
} from "@/src/queries/labour-attendance";

import {
  employeeSheetDefaults,
  employeeSheetFormSchema,
  newOvertimeLine,
  TIMES_FIELDS,
  type EmployeeRowDraft,
  type EmployeeSheetFormValues,
  type MarkGroup,
  type MarkingRow,
  type MarkingSheet,
  type TimesField,
} from "./employee-sheet-form";

/*
 * What the marking sheet and the single Employee's day (ADR CM-0058) share:
 * the form over a sheet's rows, its errors, overtime lines and Clear day.
 */

const NO_CATEGORY = "none";

function categoryValue(id: string | undefined): string {
  return id == null || id === "" ? NO_CATEGORY : id;
}

export type SheetForm = {
  control: Control<EmployeeSheetFormValues>;
  setValue: UseFormSetValue<EmployeeSheetFormValues>;
  /** Replace a row's draft through a pure change (status, times, yesterday). */
  apply: (
    index: number,
    change: (draft: EmployeeRowDraft) => EmployeeRowDraft,
  ) => void;
};

/** What saves and clears a sheet: one Project's routes, or the company's. */
export type MarkingApi = {
  mark: {
    isPending: boolean;
    /** Saves every group; `onSuccess` gets how many days were saved. */
    mutate: (groups: MarkGroup[], options: MarkingCallbacks<number>) => void;
  };
  clear: {
    isPending: boolean;
    mutate: (groups: ClearGroup[], options: MarkingCallbacks<void>) => void;
  };
};
type ClearGroup = ClearCompanyDayInput["groups"][number];
type MarkingCallbacks<T> = {
  onSuccess: (result: T) => void;
  onError: (error: Error) => void;
};

/**
 * The company-wide routes for a date. Call it above the form: a save makes
 * a fresh form, and callbacks of a hook inside it would be lost with it.
 */
export function useCompanyMarkingApi(date: string): MarkingApi {
  const mark = useMarkCompanyDay();
  const clear = useClearCompanyDay();
  return {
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
  };
}

/** A row's error: from the server (`details.employeeId`) or the form check. */
export type RowError = { message: string; field?: TimesField };

function isTimesField(value: unknown): value is TimesField {
  return TIMES_FIELDS.some((field) => field === value);
}

/** The form over a sheet's rows, and `apply` for changes to one of them. */
export function useSheetForm(sheet: MarkingSheet) {
  const { control, setValue, handleSubmit, getValues } =
    useForm<EmployeeSheetFormValues>({
      resolver: zodResolver(employeeSheetFormSchema),
      defaultValues: employeeSheetDefaults(sheet),
    });
  const apply: SheetForm["apply"] = (index, change) => {
    const before = getValues(`rows.${index}`);
    const after = change(before);
    const dirty = { shouldDirty: true };
    if (after.status !== before.status)
      setValue(`rows.${index}.status`, after.status, dirty);
    if (after.isPaidLeave !== before.isPaidLeave)
      setValue(`rows.${index}.isPaidLeave`, after.isPaidLeave, dirty);
    if (after.shift !== before.shift)
      setValue(`rows.${index}.shift`, after.shift, dirty);
    if (after.checkIn !== before.checkIn)
      setValue(`rows.${index}.checkIn`, after.checkIn, dirty);
    if (after.checkOut !== before.checkOut)
      setValue(`rows.${index}.checkOut`, after.checkOut, dirty);
    if (after.breakMinutes !== before.breakMinutes)
      setValue(`rows.${index}.breakMinutes`, after.breakMinutes, dirty);
    if (JSON.stringify(after.overtime) !== JSON.stringify(before.overtime))
      setValue(`rows.${index}.overtime`, after.overtime, dirty);
  };
  const form: SheetForm = { control, setValue, apply };
  return { form, handleSubmit, getValues };
}

/** What the form check found wrong, by row key. */
export function sheetRowErrors(
  values: EmployeeSheetFormValues,
  errors: FieldErrors<EmployeeSheetFormValues>,
): Record<string, RowError> {
  const found: Record<string, RowError> = {};
  type LineError = {
    hours?: { message?: string };
    rate?: { message?: string };
  };
  type RowFieldErrors = {
    overtime?: { message?: string } & Partial<Record<number, LineError>>;
  } & Partial<Record<TimesField, { message?: string }>>;
  const fieldErrors = (errors.rows ?? []) as unknown as Partial<
    Record<number, RowFieldErrors>
  >;
  values.rows.forEach((draft, index) => {
    const rowError = fieldErrors[index];
    if (rowError == null) return;
    const field = TIMES_FIELDS.find((name) => rowError[name]?.message != null);
    if (field != null) {
      found[draft.key] = {
        message: rowError[field]?.message ?? "Check the times.",
        field,
      };
      return;
    }
    const lines = draft.overtime.map((_, at) => rowError.overtime?.[at]);
    const line = lines.find((item) => item != null);
    found[draft.key] = {
      message:
        rowError.overtime?.message ??
        line?.hours?.message ??
        line?.rate?.message ??
        "Check this row.",
    };
  });
  return found;
}

export function SimpleSelect({
  id,
  label,
  value,
  items,
  onChange,
  className,
}: {
  id?: string;
  label: string;
  value: string;
  items: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        if (next != null) onChange(next);
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        className={cn("h-11 w-full", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        aria-label={label}
      >
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function OvertimeLines({
  index,
  row,
  sheet,
  form,
  financial,
}: {
  index: number;
  row: MarkingRow;
  sheet: MarkingSheet;
  form: SheetForm;
  financial: boolean;
}) {
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: `rows.${index}.overtime`,
  });
  const lines = useWatch({
    control: form.control,
    name: `rows.${index}.overtime`,
  });
  const categories = [
    { value: NO_CATEGORY, label: "No category" },
    ...sheet.labourCategories.map((item) => ({
      value: item.id,
      label: item.name,
    })),
  ];
  // A category the line already has but the picker no longer offers.
  for (const line of lines)
    if (
      line.labourCategoryId !== "" &&
      !categories.some((item) => item.value === line.labourCategoryId)
    )
      categories.push({
        value: line.labourCategoryId,
        label: "Other category",
      });
  return (
    <div className="bg-muted/40 space-y-3 rounded-lg border p-3">
      {fields.length === 0 ? (
        <p className="text-muted-foreground text-sm">No overtime.</p>
      ) : null}
      {fields.map((field, line) => (
        <div
          key={field.id}
          className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(8rem,1fr)_6rem_8rem_auto] sm:items-end"
        >
          {lines[line]?.fromTimes === true ? (
            <p className="text-muted-foreground col-span-2 flex flex-wrap items-center gap-2 text-xs sm:col-span-4">
              <Badge variant="secondary">From times</Badge>
              Follows check-in and check-out. Change the hours to set them
              yourself.
            </p>
          ) : null}
          <div className="col-span-2 space-y-1 sm:col-span-1">
            <Label
              htmlFor={`ot-${row.key}-${String(line)}-category`}
              className="text-xs"
            >
              Labour Category
            </Label>
            <SimpleSelect
              id={`ot-${row.key}-${String(line)}-category`}
              label={`${row.label} overtime ${String(line + 1)} category`}
              value={categoryValue(lines[line]?.labourCategoryId)}
              items={categories}
              onChange={(value) => {
                form.setValue(
                  `rows.${index}.overtime.${line}.labourCategoryId`,
                  value === NO_CATEGORY ? "" : value,
                  { shouldDirty: true },
                );
              }}
            />
          </div>
          <div className="space-y-1">
            <Label
              htmlFor={`ot-${row.key}-${String(line)}-hours`}
              className="text-xs"
              required={lines[line]?.fromTimes !== true}
            >
              Hours
            </Label>
            <Input
              id={`ot-${row.key}-${String(line)}-hours`}
              aria-label={`${row.label} overtime ${String(line + 1)} hours`}
              aria-required={lines[line]?.fromTimes !== true}
              inputMode="decimal"
              className="h-11"
              value={lines[line]?.hours ?? ""}
              onChange={(event) => {
                form.setValue(
                  `rows.${index}.overtime.${line}.hours`,
                  event.target.value,
                  { shouldDirty: true },
                );
                // Typed hours no longer follow the times (ADR CM-0011).
                if (lines[line]?.fromTimes === true)
                  form.setValue(
                    `rows.${index}.overtime.${line}.fromTimes`,
                    false,
                    { shouldDirty: true },
                  );
              }}
            />
          </div>
          <div className="space-y-1">
            <Label
              htmlFor={
                financial ? `ot-${row.key}-${String(line)}-rate` : undefined
              }
              className="text-xs"
            >
              Rate / hour
            </Label>
            {financial ? (
              <MoneyInput
                id={`ot-${row.key}-${String(line)}-rate`}
                aria-label={`${row.label} overtime ${String(line + 1)} rate`}
                className="h-11"
                value={lines[line]?.rate ?? ""}
                onChange={(event) => {
                  form.setValue(
                    `rows.${index}.overtime.${line}.rate`,
                    event.target.value,
                    { shouldDirty: true },
                  );
                }}
              />
            ) : (
              <p className="text-muted-foreground flex h-11 items-center text-sm">
                Employee&apos;s OT wage
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={`Remove ${row.label} overtime ${String(line + 1)}`}
            onClick={() => {
              remove(line);
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="h-10"
        onClick={() => {
          append(newOvertimeLine(row));
        }}
      >
        <Plus /> Add overtime line
      </Button>
    </div>
  );
}

export function ClearDayDialog({
  open,
  onOpenChange,
  clear,
  date,
  rows,
  onCleared,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clear: MarkingApi["clear"];
  date: string;
  rows: MarkingRow[];
  onCleared: (count: number) => void;
}) {
  const [error, setError] = useState<string>();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Clear {rows.length} Employee{rows.length === 1 ? "" : "s"}&apos;
            day?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Their attendance for {date} is removed and its wages are taken off
            their balances.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={clear.isPending}
            onClick={() => {
              const groups = new Map<string | null, ClearGroup>();
              for (const row of rows) {
                if (row.attendance == null) continue;
                const group = groups.get(row.projectId) ?? {
                  projectId: row.projectId,
                  employeeIds: [],
                  expected: {},
                };
                groups.set(row.projectId, group);
                group.employeeIds.push(row.employeeId);
                group.expected[row.employeeId] = row.attendance.updatedAt;
              }
              clear.mutate([...groups.values()], {
                onSuccess: () => {
                  onOpenChange(false);
                  onCleared(rows.length);
                },
                onError: (failure) => {
                  setError(
                    failure instanceof QueryHttpError
                      ? failure.message
                      : "Something went wrong. Please try again.",
                  );
                },
              });
            }}
          >
            Clear day
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The row an error is about, by its `details` Employee and Project. */
export function errorRow(
  rows: readonly MarkingRow[],
  details: unknown,
): MarkingRow | undefined {
  if (
    details == null ||
    typeof details !== "object" ||
    !("employeeId" in details)
  )
    return undefined;
  const { employeeId } = details;
  const own = rows.filter((row) => row.employeeId === employeeId);
  const projectId = "projectId" in details ? details.projectId : undefined;
  return own.find((row) => row.projectId === projectId) ?? own[0];
}

/** `details.field` when it names one of the row's time fields. */
export function timesFieldOf(details: unknown): TimesField | undefined {
  if (details != null && typeof details === "object" && "field" in details)
    return isTimesField(details.field) ? details.field : undefined;
  return undefined;
}
