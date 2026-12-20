"use client";

import {
  ChevronDown,
  ClipboardCopy,
  Clock,
  Search,
  UserCheck,
} from "lucide-react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { useMemo, useState } from "react";
import { useWatch } from "react-hook-form";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { EmptyState } from "@repo/ui/components/empty-state";
import { FilterTabs, type FilterTab } from "@repo/ui/components/filter-tabs";
import { Input } from "@repo/ui/components/input";
import { Switch } from "@repo/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { cn } from "@repo/ui/lib/utils";

import { FormAlert } from "@/components/auth/form-alert";
import { formatPaise } from "@/components/money/money-input";
import { QueryHttpError } from "@/src/queries/http";
import type { AttendanceStatus } from "@/src/queries/labour-attendance";

import {
  ClearDayDialog,
  errorRow,
  OvertimeLines,
  SimpleSelect,
  sheetRowErrors,
  timesFieldOf,
  useSheetForm,
  type MarkingApi,
  type RowError,
  type SheetForm,
} from "./employee-marking-parts";
import {
  isRowDirty,
  isTimedStatus,
  markGroups,
  NO_SHIFT,
  previewEarned,
  SHIFT_OPTIONS,
  STATUS_LABELS,
  STATUS_OPTIONS,
  withStatus,
  withTimes,
  withYesterday,
  type EmployeeRowDraft,
  type MarkingRow,
  type MarkingSheet,
  type TimesPatch,
} from "./employee-sheet-form";
import { RowTimes, SetTimesDialog, workingDayLabel } from "./employee-times";

const ALL_PLACES = "all";

/** A row's place in the Project filter. */
function placeValue(row: MarkingRow): string {
  return row.projectId ?? "none";
}

/** The Projects on a company-wide sheet, by name, then No Project. */
function placeOptions(
  rows: readonly MarkingRow[],
): { value: string; label: string }[] {
  const places = new Map<string, string>();
  for (const row of rows)
    if (row.place != null) places.set(placeValue(row), row.place.name);
  return [...places]
    .map(([value, label]) => ({ value, label }))
    .sort(
      (a, b) =>
        Number(a.value === "none") - Number(b.value === "none") ||
        a.label.localeCompare(b.label, "en", { numeric: true }),
    );
}

type ShowFilter = "all" | "not_marked" | AttendanceStatus;

export type MarkingFilters = {
  search: string;
  /** A Project's id, "none" for no Project, or every place. */
  place: string;
  show: ShowFilter;
};

export const NO_FILTERS: MarkingFilters = {
  search: "",
  place: ALL_PLACES,
  show: "all",
};

const SHOW_FILTERS: readonly FilterTab<ShowFilter>[] = [
  { value: "all", label: "All" },
  { value: "not_marked", label: "Not marked" },
  ...STATUS_OPTIONS.map(({ value }) => ({
    value,
    label: STATUS_LABELS[value],
  })),
];

/** By what is saved, so a row stays in place while it is being marked. */
function isShown(row: MarkingRow, show: ShowFilter): boolean {
  if (show === "all") return true;
  if (show === "not_marked") return row.attendance == null;
  return row.attendance?.status === show;
}

/** Decimal hours of the row's overtime lines, for the OT button. */
function overtimeTotal(draft: EmployeeRowDraft): string | null {
  let hundredths = 0;
  for (const line of draft.overtime) {
    const hours = Number(line.hours);
    if (line.hours.trim() !== "" && Number.isFinite(hours))
      hundredths += Math.round(hours * 100);
  }
  return hundredths > 0 ? String(hundredths / 100) : null;
}

/** Which Project a row of the company-wide sheet is for. */
function PlaceBadges({ row }: { row: MarkingRow }) {
  if (row.place == null) return null;
  return (
    <>
      <Badge variant="outline">{row.place.name}</Badge>
      {row.place.rows > 1 ? (
        <Badge
          variant="secondary"
          title="Each Project they are marked at pays the day"
        >
          {row.place.rows} places today
        </Badge>
      ) : null}
    </>
  );
}

function ReadOnlyRow({
  row,
  selected,
  onSelect,
}: {
  row: MarkingRow;
  selected: boolean;
  onSelect: (on: boolean) => void;
}) {
  const day = row.attendance;
  return (
    <li
      aria-label={row.label}
      className="bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
    >
      <div className="flex items-start gap-3">
        {/* A saved day the Role may clear but not change. */}
        {row.canClear ? (
          <Checkbox
            aria-label={`Select ${row.label}`}
            className="mt-1 size-5"
            checked={selected}
            onCheckedChange={(on) => {
              onSelect(on);
            }}
          />
        ) : null}
        <div>
          <p className="font-medium">{row.name}</p>
          <p className="text-muted-foreground text-xs">
            {[
              row.role?.name,
              row.place?.name,
              ...(row.heldByRole
                ? []
                : [
                    row.isActive ? "No longer on this Project" : "Inactive",
                    "read-only",
                  ]),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      {day == null ? (
        row.heldByRole ? (
          <span className="text-muted-foreground text-sm">Not marked</span>
        ) : null
      ) : (
        <span className="text-sm">
          {STATUS_LABELS[day.status]}
          {day.isPaidLeave ? " (paid)" : ""}
          {day.checkIn == null
            ? ""
            : ` · ${day.checkIn}–${day.checkOut ?? "…"}`}
          {Number(day.overtimeHours) > 0 ? ` · ${day.overtimeHours} h OT` : ""}
          {day.total == null ? "" : ` · ${formatPaise(day.total)}`}
        </span>
      )}
    </li>
  );
}

function SheetRow({
  index,
  row,
  sheet,
  date,
  form,
  financial,
  selected,
  onSelect,
  error,
}: {
  index: number;
  row: MarkingRow;
  sheet: MarkingSheet;
  date: string;
  form: SheetForm;
  financial: boolean;
  selected: boolean;
  onSelect: (on: boolean) => void;
  error: RowError | undefined;
}) {
  const draft = useWatch({ control: form.control, name: `rows.${index}` });
  const [open, setOpen] = useState(
    draft.overtime.length > 0 && row.attendance == null,
  );
  const dirty = isRowDirty(row, draft);
  const preview = financial ? previewEarned(row, draft, date) : null;
  const timed = isTimedStatus(draft.status);
  const overtimeHours = overtimeTotal(draft);
  const setStatus = (status: AttendanceStatus) => {
    form.apply(index, (current) => withStatus(row, current, status));
  };
  const setTimes = (patch: TimesPatch) => {
    form.apply(index, (current) => withTimes(row, current, patch));
  };
  // A field error shows on the field; anything else under the row.
  const onField = error?.field != null && timed;
  const shiftItems = [
    { value: NO_SHIFT, label: "No shift" },
    ...SHIFT_OPTIONS.map((shift) => ({ value: shift, label: shift })),
  ];
  if (
    draft.shift !== "" &&
    !SHIFT_OPTIONS.some((shift) => shift === draft.shift)
  )
    shiftItems.push({ value: draft.shift, label: draft.shift });

  return (
    <li
      aria-label={row.label}
      data-dirty={dirty ? "true" : undefined}
      className={cn(
        "bg-card space-y-3 rounded-xl border p-3",
        dirty && "border-primary/60 ring-primary/20 ring-2",
        error != null && "border-destructive",
      )}
    >
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[auto_minmax(10rem,1fr)_auto_9rem_12rem] lg:items-center">
        <div className="flex items-start gap-3 lg:contents">
          <Checkbox
            aria-label={`Select ${row.label}`}
            className="mt-1 size-5 lg:mt-0"
            checked={selected}
            onCheckedChange={(on) => {
              onSelect(on);
            }}
          />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {row.name}
              {row.employeeCode == null ? null : (
                <span className="text-muted-foreground text-xs">
                  {row.employeeCode}
                </span>
              )}
              {dirty ? (
                <span
                  className="bg-primary inline-block size-2 rounded-full"
                  title="Unsaved change"
                >
                  <span className="sr-only">Unsaved change</span>
                </span>
              ) : null}
            </p>
            <p className="text-muted-foreground text-xs">
              {[
                row.role?.name,
                row.labourCategory?.name,
                row.wageType === "monthly" ? "Monthly" : "Daily",
                workingDayLabel(row),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              <PlaceBadges row={row} />
              {row.isWeeklyHoliday ? (
                <Badge variant="secondary">Weekly holiday</Badge>
              ) : null}
              {row.attendance != null ? (
                <Badge variant="outline">Saved</Badge>
              ) : null}
            </div>
          </div>
        </div>

        <ToggleGroup
          aria-label={`${row.label} status`}
          variant="outline"
          spacing={0}
          className="w-full lg:w-auto"
          value={draft.status === "" ? [] : [draft.status]}
          onValueChange={(value: string[]) => {
            const next = value[0] as AttendanceStatus | undefined;
            if (next != null) setStatus(next);
          }}
        >
          {STATUS_OPTIONS.map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              aria-label={`${row.label} ${option.label}`}
              className="data-[pressed]:bg-primary data-[pressed]:text-primary-foreground h-11 flex-1 px-3 lg:flex-none"
            >
              {option.short}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {timed ? (
          <div className="lg:col-span-3 lg:col-start-3 lg:row-start-2">
            <RowTimes
              row={row}
              draft={draft}
              serverError={
                error?.field == null
                  ? undefined
                  : { field: error.field, message: error.message }
              }
              onChange={setTimes}
            />
          </div>
        ) : null}

        <SimpleSelect
          label={`${row.label} shift`}
          value={draft.shift === "" ? NO_SHIFT : draft.shift}
          items={shiftItems}
          onChange={(value) => {
            form.setValue(
              `rows.${index}.shift`,
              value === NO_SHIFT ? "" : value,
              {
                shouldDirty: true,
              },
            );
          }}
        />

        {/* A fixed column on desktop, so every row's status lines up. */}
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <Button
            type="button"
            variant="outline"
            className="h-11 min-w-20 justify-between"
            aria-expanded={open}
            aria-label={`${row.label} overtime`}
            disabled={draft.status === "absent"}
            onClick={() => {
              setOpen((value) => !value);
            }}
          >
            OT
            {overtimeHours == null ? "" : ` ${overtimeHours} h`}
            <ChevronDown
              className={cn("transition-transform", open && "rotate-180")}
            />
          </Button>
          {preview == null ? null : (
            <span
              className="text-sm font-medium tabular-nums lg:ml-auto"
              aria-label={`${row.label} earns`}
            >
              {formatPaise(preview)}
            </span>
          )}
        </div>
      </div>

      {draft.status === "on_leave" ? (
        <label className="flex items-center gap-3 text-sm">
          <Switch
            aria-label={`${row.label} paid leave`}
            checked={draft.isPaidLeave}
            onCheckedChange={(on) => {
              form.setValue(`rows.${index}.isPaidLeave`, on, {
                shouldDirty: true,
              });
            }}
          />
          Paid Leave
        </label>
      ) : null}

      {open && draft.status !== "absent" ? (
        <OvertimeLines
          index={index}
          row={row}
          sheet={sheet}
          form={form}
          financial={financial}
        />
      ) : null}

      {error == null || onField ? null : (
        <p role="alert" className="text-destructive text-sm">
          {error.message}
        </p>
      )}
    </li>
  );
}

/**
 * The marking sheet for one date: a row per Employee with status buttons,
 * Paid Leave on Leave, shift and overtime lines; check-in, check-out and
 * break on Present / Half Day with overtime from the times (ADR CM-0011);
 * multi-select bulk marks and "Set times", "Mark all present" and "Copy
 * yesterday". Save sends only the rows that changed, each with its loaded
 * `updatedAt`.
 *
 * On the company-wide sheet (ADR CM-0057) each row names its Project, and
 * the rows can be narrowed by Project and by the saved status. An Employee
 * with a row at several Projects is paid at each one marked, so "Mark all
 * present" and "Select all" leave those rows to be marked one by one.
 *
 * Rows the Role can't mark are read-only, and an action no row allows is
 * hidden.
 */
export function EmployeeMarkingSheet({
  api,
  date,
  sheet,
  filters,
  onFiltersChange,
  onSaved,
}: {
  api: MarkingApi;
  date: string;
  sheet: MarkingSheet;
  /** Held by the page, so they outlive the fresh form after a save. */
  filters: MarkingFilters;
  onFiltersChange: (filters: MarkingFilters) => void;
  onSaved: (message: string) => void;
}) {
  const financial = sheet.totals.earned != null;
  const { form, handleSubmit, getValues } = useSheetForm(sheet);
  const { control, apply } = form;
  const rows = useWatch({ control, name: "rows" });
  const { mark, clear } = api;
  const company = sheet.employees.some((row) => row.place != null);
  const { search, show } = filters;
  const places = useMemo(() => placeOptions(sheet.employees), [sheet]);
  // A Project nobody is on that day shows everyone rather than no one.
  const place = places.some((option) => option.value === filters.place)
    ? filters.place
    : ALL_PLACES;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rowErrors, setRowErrors] = useState<Record<string, RowError>>({});
  const [formError, setFormError] = useState<string>();
  const [clearing, setClearing] = useState(false);
  const [settingTimes, setSettingTimes] = useState(false);
  const [notice, setNotice] = useState<string>();

  const matching = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sheet.employees
      .map((row, index) => ({ row, index }))
      .filter(
        ({ row }) =>
          (place === ALL_PLACES || placeValue(row) === place) &&
          (term === "" ||
            row.name.toLowerCase().includes(term) ||
            (row.employeeCode ?? "").toLowerCase().includes(term)),
      );
  }, [sheet.employees, search, place]);
  const visible = matching.filter(({ row }) => isShown(row, show));
  const markable = visible.filter(({ row }) => row.canMark);
  const selectable = visible.filter(({ row }) => row.canMark || row.canClear);
  // Marking one of these at every Project would pay the day more than once.
  const atOnePlace = ({ row }: { row: MarkingRow }) =>
    (row.place?.rows ?? 1) === 1;
  const bulkable = markable.filter(atOnePlace);
  const bulkSelectable = selectable.filter(atOnePlace);
  const canMarkAny = sheet.employees.some((row) => row.canMark);
  const canSelectAny =
    canMarkAny || sheet.employees.some((row) => row.canClear);
  const leftOut = new Set(
    markable.flatMap(({ row }) =>
      (row.place?.rows ?? 1) > 1 ? [row.employeeId] : [],
    ),
  ).size;
  const dirtyCount = sheet.employees.filter((row, index) => {
    const draft = rows[index];
    return draft != null && isRowDirty(row, draft);
  }).length;
  const selectedRows = sheet.employees.filter((row) => selected.has(row.key));
  const selectedSaved = selectedRows.filter((row) => row.canClear);
  const selectedIndexes = sheet.employees.flatMap((row, index) =>
    row.canMark && selected.has(row.key) ? [index] : [],
  );
  const timedIndexes = selectedIndexes.filter((index) =>
    isTimedStatus(rows[index]?.status ?? ""),
  );
  const allSelected =
    bulkSelectable.length > 0 &&
    bulkSelectable.every(({ row }) => selected.has(row.key));
  const hasYesterday = markable.some(
    ({ row }) => row.yesterday != null && row.attendance == null,
  );

  const select = (key: string, on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const setStatusAt = (index: number, status: AttendanceStatus) => {
    const row = sheet.employees[index];
    if (row != null) apply(index, (draft) => withStatus(row, draft, status));
  };

  const bulk = (status: AttendanceStatus) => {
    sheet.employees.forEach((row, index) => {
      if (row.canMark && selected.has(row.key)) setStatusAt(index, status);
    });
  };

  const submit = handleSubmit(
    (values) => {
      setRowErrors({});
      setFormError(undefined);
      const groups = markGroups(sheet, values);
      if (groups.length === 0) {
        setFormError("Nothing to save: mark a status first.");
        return;
      }
      mark.mutate(groups, {
        onSuccess: (saved) => {
          onSaved(
            company
              ? `Saved ${String(saved)} day${saved === 1 ? "" : "s"}.`
              : `Saved ${String(saved)} Employee${saved === 1 ? "" : "s"}.`,
          );
        },
        onError: (failure) => {
          if (failure instanceof QueryHttpError) {
            const row = errorRow(sheet.employees, failure.details);
            if (row != null) {
              setRowErrors({
                [row.key]: {
                  message: failure.message,
                  field: timesFieldOf(failure.details),
                },
              });
              setFormError(`Not saved: see ${row.label}.`);
              return;
            }
            setFormError(failure.message);
            return;
          }
          setFormError("Something went wrong. Please try again.");
        },
      });
    },
    (errors) => {
      setRowErrors(sheetRowErrors(getValues(), errors));
      setFormError("Some rows need fixing.");
    },
  );

  return (
    <form
      aria-label="Employee attendance"
      className="space-y-4 pb-20 lg:pb-0"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="relative w-full sm:w-64">
          <Search className="text-muted-foreground pointer-events-none absolute top-3 left-3 size-4" />
          <Input
            aria-label="Search Employees"
            placeholder="Search name or Employee Id"
            className="h-10 pl-9"
            value={search}
            onChange={(event) => {
              onFiltersChange({ ...filters, search: event.target.value });
            }}
          />
        </div>
        {places.length > 1 ? (
          <div className="w-full sm:w-56">
            <SimpleSelect
              label="Project"
              value={place}
              items={[{ value: ALL_PLACES, label: "All Projects" }, ...places]}
              onChange={(next) => {
                onFiltersChange({ ...filters, place: next });
              }}
              className="h-10"
            />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {canMarkAny ? (
            <Button
              type="button"
              variant="outline"
              className="h-10"
              title="Every visible Employee Present, except weekly holidays"
              disabled={bulkable.length === 0}
              onClick={() => {
                for (const { row, index } of bulkable)
                  if (!row.isWeeklyHoliday) setStatusAt(index, "present");
                setNotice(
                  leftOut > 0
                    ? `${String(leftOut)} Employee${leftOut === 1 ? " is" : "s are"} at more than one place: mark each place yourself`
                    : undefined,
                );
              }}
            >
              <UserCheck /> Mark all present
            </Button>
          ) : null}
          {hasYesterday ? (
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => {
                for (const { row, index } of markable) {
                  if (
                    row.yesterday == null ||
                    row.attendance != null ||
                    row.isWeeklyHoliday
                  )
                    continue;
                  apply(index, (draft) => withYesterday(row, draft));
                }
              }}
            >
              <ClipboardCopy /> Copy yesterday
            </Button>
          ) : null}
        </div>
      </div>

      {company ? (
        <FilterTabs
          aria-label="Show"
          className="[contain:inline-size]"
          items={SHOW_FILTERS.map((item) => ({
            ...item,
            count: matching.filter(({ row }) => isShown(row, item.value))
              .length,
          }))}
          value={show}
          onValueChange={(next) => {
            onFiltersChange({ ...filters, show: next });
          }}
        />
      ) : null}

      <div
        className={cn(
          "flex flex-wrap items-center gap-3",
          canSelectAny && "bg-card rounded-lg border px-3 py-2",
        )}
      >
        {canSelectAny ? (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              aria-label="Select all shown"
              className="size-5"
              checked={allSelected}
              onCheckedChange={(on) => {
                setSelected((current) => {
                  const next = new Set(current);
                  for (const { row } of on ? bulkSelectable : selectable)
                    if (on) next.add(row.key);
                    else next.delete(row.key);
                  return next;
                });
              }}
            />
            {selected.size > 0
              ? `${String(selected.size)} selected`
              : "Select all"}
          </label>
        ) : null}
        {selected.size > 0 ? (
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Bulk actions"
          >
            {selectedIndexes.length > 0 ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    bulk("present");
                  }}
                >
                  Mark selected Present
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    bulk("absent");
                  }}
                >
                  Mark selected Absent
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    bulk("holiday");
                  }}
                >
                  Mark selected Holiday
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setNotice(undefined);
                    setSettingTimes(true);
                  }}
                >
                  <Clock /> Set times
                </Button>
              </>
            ) : null}
            {selectedSaved.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-destructive"
                onClick={() => {
                  setClearing(true);
                }}
              >
                Clear day ({selectedSaved.length})
              </Button>
            ) : null}
          </div>
        ) : null}
        <span
          className="text-muted-foreground ml-auto text-sm"
          aria-live="polite"
        >
          {notice == null ? "" : `${notice} · `}
          {sheet.totals.marked} saved
          {dirtyCount > 0 ? ` · ${String(dirtyCount)} unsaved` : ""}
          {sheet.totals.earned == null
            ? ""
            : ` · ${formatPaise(sheet.totals.earned + (sheet.totals.overtimeAmount ?? 0))} wages`}
        </span>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          className="bg-card border"
          icon={MagnifyingGlassIcon}
          tone="neutral"
          title="No Employee matches the filter."
        />
      ) : (
        <ul className="space-y-2">
          {visible.map(({ row, index }) =>
            row.canMark ? (
              <SheetRow
                key={row.key}
                index={index}
                row={row}
                sheet={sheet}
                date={date}
                form={form}
                financial={financial}
                selected={selected.has(row.key)}
                onSelect={(on) => {
                  select(row.key, on);
                }}
                error={rowErrors[row.key]}
              />
            ) : (
              <ReadOnlyRow
                key={row.key}
                row={row}
                selected={selected.has(row.key)}
                onSelect={(on) => {
                  select(row.key, on);
                }}
              />
            ),
          )}
        </ul>
      )}

      {canMarkAny ? (
        <div
          className={cn(
            "bg-background/95 fixed inset-x-0 bottom-0 z-10 flex items-center gap-3 border-t p-3",
            // The company-wide sheet is long: Save stays in view.
            company
              ? "lg:sticky lg:px-0"
              : "lg:static lg:border-0 lg:bg-transparent lg:p-0",
          )}
        >
          <FormAlert message={formError} />
          <Button
            type="submit"
            className="ml-auto h-11 min-w-32"
            disabled={mark.isPending || dirtyCount === 0}
          >
            {mark.isPending
              ? "Saving…"
              : dirtyCount > 0
                ? `Save ${String(dirtyCount)}`
                : "Save"}
          </Button>
        </div>
      ) : null}

      <SetTimesDialog
        open={settingTimes}
        onOpenChange={setSettingTimes}
        eligible={timedIndexes.length}
        skipped={selectedIndexes.length - timedIndexes.length}
        onApply={(patch) => {
          for (const index of timedIndexes) {
            const row = sheet.employees[index];
            if (row != null)
              apply(index, (draft) => withTimes(row, draft, patch));
          }
          const skipped = selectedIndexes.length - timedIndexes.length;
          setNotice(
            `Times set for ${String(timedIndexes.length)} Employee${timedIndexes.length === 1 ? "" : "s"}${skipped > 0 ? `, ${String(skipped)} skipped` : ""}`,
          );
          setSettingTimes(false);
        }}
      />

      <ClearDayDialog
        open={clearing}
        onOpenChange={setClearing}
        clear={clear}
        date={date}
        rows={selectedSaved}
        onCleared={(count) => {
          setSelected(new Set());
          onSaved(
            `Cleared ${String(count)} Employee${count === 1 ? "" : "s"}.`,
          );
        }}
      />
    </form>
  );
}
