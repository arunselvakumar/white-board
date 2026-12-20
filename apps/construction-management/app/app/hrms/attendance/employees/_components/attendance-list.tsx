"use client";

import { useQuery, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { MagnifyingGlassIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import {
  Camera,
  Download,
  ExternalLink,
  Keyboard,
  Search,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useId, type ReactNode } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { FilterTabs } from "@repo/ui/components/filter-tabs";
import { Input } from "@repo/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { cn } from "@repo/ui/lib/utils";

import {
  ATTENDANCE_PERIODS,
  formatDayTime,
  formatListDate,
  formatMinutes,
  localToday,
  PERIOD_LABELS,
  periodRange,
  type AttendancePeriod,
} from "@/app/app/_components/attendance/attendance-period";
import { SimpleSelect } from "@/app/app/_components/attendance/employee-marking-parts";
import {
  NO_PROJECT_NAME,
  STATUS_LABELS,
  STATUS_OPTIONS,
} from "@/app/app/_components/attendance/employee-sheet-form";
import { CheckInAvatar } from "@/app/app/_components/check-in/check-in-avatar";
import { mapsUrl } from "@/app/app/_components/check-in/check-in-entry-parts";
import { ResponsiveListSkeleton } from "@/app/app/_components/finance/finance-skeletons";
import { HrmsEmpty } from "@/app/app/hrms/_components/hrms-parts";
import { endsNextDay } from "@/src/labour/domain/wages";
import {
  attendanceRegisterExportUrl,
  attendanceRegisterQuery,
  type AttendanceRegisterFilter,
  type AttendanceRegisterRow,
  type AttendanceStatus,
} from "@/src/queries/labour-attendance";
import { projectOptionsQuery } from "@/src/queries/projects";

export type AttendanceListSearch = {
  period: AttendancePeriod;
  from: string | null;
  to: string | null;
  status: AttendanceStatus | "not_marked" | null;
  department: string | null;
  project: string | null;
  q: string;
};

const ALL = "all";
const NONE = "none";

const PERIOD_TABS = ATTENDANCE_PERIODS.map((value) => ({
  value,
  label: PERIOD_LABELS[value],
}));

const STATUS_ITEMS: { value: string; label: string }[] = [
  { value: ALL, label: "All Statuses" },
  { value: "not_marked", label: "Not marked" },
  ...STATUS_OPTIONS.map(({ value }) => ({
    value,
    label: STATUS_LABELS[value],
  })),
];

const STATUS_TONE: Record<AttendanceStatus | "not_marked", string> = {
  present:
    "bg-emerald-600/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400",
  half_day:
    "bg-amber-600/10 text-amber-700 dark:bg-amber-400/10 dark:text-amber-400",
  absent: "bg-destructive/10 text-destructive",
  on_leave: "bg-sky-600/10 text-sky-700 dark:bg-sky-400/10 dark:text-sky-400",
  holiday:
    "bg-violet-600/10 text-violet-700 dark:bg-violet-400/10 dark:text-violet-400",
  not_marked: "bg-muted text-muted-foreground",
};

export function AttendanceStatusBadge({
  status,
  isPaidLeave,
}: {
  status: AttendanceStatus | null;
  isPaidLeave: boolean;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("border-0", STATUS_TONE[status ?? "not_marked"])}
    >
      {status == null
        ? "Not marked"
        : status === "on_leave" && isPaidLeave
          ? "Paid Leave"
          : STATUS_LABELS[status]}
    </Badge>
  );
}

type Recorded = NonNullable<AttendanceRegisterRow["recorded"]["checkIn"]>;

/** The Branch or Site, how far outside the fence, or the point itself. */
function recordedPlace(record: Recorded): string {
  if (record.location == null) return "No location";
  if (record.place != null) return record.place;
  if (record.fence === "outside")
    return `${(record.metresOutside ?? 0).toLocaleString("en-IN")} m outside the site`;
  const { latitude, longitude } = record.location;
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

/** Where one end of the day was recorded: "In" or "Out", then the place. */
function RecordedEnd({
  end,
  time,
  record,
}: {
  end: "In" | "Out";
  /** The day's time for that end; without one the line is left out. */
  time: string | null;
  record: Recorded | null;
}) {
  if (time == null) return null;
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm">
      <span
        className={cn(
          "w-8 shrink-0 rounded-sm py-0.5 text-center text-xs font-semibold",
          end === "In"
            ? "bg-emerald-600/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400"
            : "bg-destructive/10 text-destructive",
        )}
      >
        {end}
      </span>
      {record == null ? (
        <span className="text-muted-foreground flex items-center gap-1">
          <Keyboard aria-hidden="true" className="size-3.5" />
          By hand
        </span>
      ) : record.location == null ? (
        <span className="text-muted-foreground flex items-center gap-1">
          <Camera aria-hidden="true" className="size-3.5" />
          No location
        </span>
      ) : (
        <a
          href={mapsUrl(record.location)}
          target="_blank"
          rel="noreferrer"
          // The row opens the day; the link only the map.
          onClick={(event) => {
            event.stopPropagation();
          }}
          className="flex min-w-0 items-center gap-1 underline-offset-4 hover:underline"
        >
          <span className="truncate">{recordedPlace(record)}</span>
          <ExternalLink
            aria-hidden="true"
            className="text-muted-foreground size-3 shrink-0"
          />
          <span className="sr-only">Open in Maps</span>
        </a>
      )}
    </p>
  );
}

function Recorded({ row }: { row: AttendanceRegisterRow }) {
  if (row.checkIn == null)
    return <span className="text-muted-foreground">—</span>;
  return (
    <div className="space-y-1">
      <RecordedEnd end="In" time={row.checkIn} record={row.recorded.checkIn} />
      <RecordedEnd
        end="Out"
        time={row.checkOut}
        record={row.recorded.checkOut}
      />
    </div>
  );
}

function CheckOutCell({ row }: { row: AttendanceRegisterRow }) {
  if (row.checkIn == null)
    return <span className="text-muted-foreground">—</span>;
  if (row.checkOut == null)
    return <span className="text-muted-foreground text-sm">Not yet</span>;
  return (
    <>
      <p className="tabular-nums">
        {formatDayTime(row.checkOut)}
        {endsNextDay(row.checkIn, row.checkOut) ? (
          <span className="text-muted-foreground text-xs"> +1 day</span>
        ) : null}
      </p>
      <p className="text-muted-foreground text-xs">OT {row.overtimeHours} h</p>
    </>
  );
}

function rowId(row: AttendanceRegisterRow): string {
  return `${row.employeeId}|${row.project?.id ?? NONE}|${row.date}`;
}

/** Names the row: the Employee, and the Project when they have several rows. */
function rowLabel(row: AttendanceRegisterRow): string {
  return row.places > 1
    ? `${row.name}, ${row.project?.name ?? NO_PROJECT_NAME}`
    : row.name;
}

function OpenButton({
  row,
  canTake,
  onOpen,
}: {
  row: AttendanceRegisterRow;
  canTake: boolean;
  onOpen: () => void;
}) {
  const take = row.status == null && canTake;
  return (
    <Button
      type="button"
      variant={take ? "default" : "outline"}
      size="sm"
      aria-label={
        take
          ? `Take attendance: ${rowLabel(row)}`
          : `Details: ${rowLabel(row)}, ${formatListDate(row.date).day}`
      }
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
    >
      {take ? "Take" : "Details"}
    </Button>
  );
}

function Who({ row }: { row: AttendanceRegisterRow }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <CheckInAvatar name={row.name} className="size-9" />
      <div className="min-w-0">
        <p className="truncate font-medium">{row.name}</p>
        <p className="text-muted-foreground truncate text-xs">
          {[row.employeeCode, row.project?.name ?? NO_PROJECT_NAME]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </div>
  );
}

export const ATTENDANCE_LIST_HEADERS = [
  "Employee",
  "Department",
  "Date",
  "Status",
  "Check-In",
  "Check-Out",
  "Duration",
  "Location recorded",
] as const;

function Rows({
  rows,
  canTake,
  onOpen,
}: {
  rows: AttendanceRegisterRow[];
  canTake: boolean;
  onOpen: (row: AttendanceRegisterRow) => void;
}) {
  return (
    <>
      <div className="bg-card hidden overflow-hidden rounded-xl border lg:block">
        <Table aria-label="Attendance">
          <TableHeader>
            <TableRow>
              {ATTENDANCE_LIST_HEADERS.map((header) => (
                <TableHead key={header} className="first:pl-4">
                  {header}
                </TableHead>
              ))}
              <TableHead className="bg-card sticky right-0 pr-4">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const date = formatListDate(row.date);
              return (
                <TableRow
                  key={rowId(row)}
                  aria-label={rowLabel(row)}
                  // For the mouse; the button does the same for the keyboard.
                  className="cursor-pointer"
                  onClick={() => {
                    onOpen(row);
                  }}
                >
                  <TableCell className="max-w-56 py-3 pl-4">
                    <Who row={row} />
                  </TableCell>
                  <TableCell className="max-w-40">
                    <p className="truncate">{row.department?.name ?? "—"}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {row.role?.name}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p>{date.day}</p>
                    <p className="text-muted-foreground text-xs">
                      {date.weekday}
                    </p>
                  </TableCell>
                  <TableCell>
                    <AttendanceStatusBadge {...row} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.checkIn == null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      formatDayTime(row.checkIn)
                    )}
                  </TableCell>
                  <TableCell>
                    <CheckOutCell row={row} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.minutes == null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <>
                        <p>{formatMinutes(row.minutes)}</p>
                        <p className="text-muted-foreground text-xs">
                          {row.breakMinutes ?? 0} min break
                        </p>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="max-w-52">
                    <Recorded row={row} />
                  </TableCell>
                  <TableCell className="bg-card sticky right-0 pr-4 text-right">
                    <OpenButton
                      row={row}
                      canTake={canTake}
                      onOpen={() => {
                        onOpen(row);
                      }}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul aria-label="Attendance" className="space-y-2 lg:hidden">
        {rows.map((row) => {
          const date = formatListDate(row.date);
          return (
            <li
              key={rowId(row)}
              aria-label={rowLabel(row)}
              className="bg-card space-y-3 rounded-xl border p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <Who row={row} />
                <OpenButton
                  row={row}
                  canTake={canTake}
                  onOpen={() => {
                    onOpen(row);
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <AttendanceStatusBadge {...row} />
                <span className="text-muted-foreground">
                  {[row.department?.name, `${date.weekday}, ${date.day}`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              {row.checkIn == null ? null : (
                <>
                  <p className="text-sm tabular-nums">
                    {formatDayTime(row.checkIn)} –{" "}
                    {row.checkOut == null
                      ? "not out yet"
                      : formatDayTime(row.checkOut)}
                    {row.minutes == null
                      ? ""
                      : ` · ${formatMinutes(row.minutes)}`}
                    {Number(row.overtimeHours) > 0
                      ? ` · OT ${row.overtimeHours} h`
                      : ""}
                  </p>
                  <Recorded row={row} />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function AttendanceListSkeleton() {
  return (
    <ResponsiveListSkeleton
      label="Loading attendance"
      columns={[
        ...ATTENDANCE_LIST_HEADERS.map((header) => ({ header })),
        { header: null, kind: "actions" as const },
      ]}
      rows={8}
      breakpoint="lg"
    />
  );
}

function CustomRange({
  from,
  to,
  today,
  onChange,
}: {
  from: string;
  to: string;
  today: string;
  onChange: (range: { from: string; to: string }) => void;
}) {
  const id = useId();
  const field = (name: "from" | "to", label: string, value: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        type="date"
        className="h-10 w-full sm:w-44"
        value={value}
        max={today}
        onChange={(event) => {
          if (event.target.value !== "")
            onChange({ from, to, [name]: event.target.value });
        }}
      />
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex">
      {field("from", "From", from)}
      {field("to", "To", to)}
    </div>
  );
}

function filterOf(
  search: AttendanceListSearch,
  today: string,
): AttendanceRegisterFilter {
  const range = periodRange(search.period, today, search);
  return {
    ...range,
    // A range lists marked days only.
    status:
      search.status === "not_marked" && range.from !== range.to
        ? null
        : search.status,
    departmentId: search.department,
    projectId: search.project,
    q: search.q,
  };
}

/**
 * Everyone's attendance as a table (ADR CM-0058): on one date every
 * Employee, marked or not; over a longer period the days that are marked,
 * newest first. Choosing a row opens that Employee's day.
 */
export function AttendanceList({
  canTake,
  canAddEmployee,
  search,
  onSearchChange,
  onOpen,
  message,
}: {
  /** Create on Attendance: a day not marked yet can be taken. */
  canTake: boolean;
  /** Create on Employees. */
  canAddEmployee: boolean;
  search: AttendanceListSearch;
  onSearchChange: (patch: Partial<AttendanceListSearch>) => void;
  onOpen: (row: AttendanceRegisterRow) => void;
  /** What the last save did. */
  message: ReactNode;
}) {
  const today = localToday();
  // The last rows stay on screen, dimmed, while the next ones load.
  const shown = useDeferredValue(search);
  const filter = filterOf(shown, today);
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(attendanceRegisterQuery(filter));
  const projects = useQuery(projectOptionsQuery);
  const projectItems = projects.data?.items ?? [];
  const [first] = data.pages;
  const rows = data.pages.flatMap((page) => page.items);
  const oneDay = filter.from === filter.to;
  // An Employee at two Projects has two rows on one date.
  const count = oneDay
    ? new Set(rows.map((row) => row.employeeId)).size
    : (first?.total ?? 0);
  const filtered =
    filter.status != null ||
    filter.departmentId != null ||
    filter.projectId != null ||
    filter.q.trim() !== "";
  const typed = filterOf(search, today);

  const select = (
    label: string,
    allLabel: string,
    value: string | null,
    items: readonly { id: string; name: string }[],
    noneLabel: string,
    onChange: (value: string | null) => void,
  ) => (
    <SimpleSelect
      label={label}
      className="h-10 sm:w-48"
      value={value ?? ALL}
      items={[
        { value: ALL, label: allLabel },
        ...items.map((item) => ({ value: item.id, label: item.name })),
        { value: NONE, label: noneLabel },
      ]}
      onChange={(next) => {
        onChange(next === ALL ? null : next);
      }}
    />
  );

  return (
    <div className="space-y-4">
      <FilterTabs
        aria-label="Period"
        className="[contain:inline-size]"
        items={PERIOD_TABS}
        value={search.period}
        onValueChange={(period) => {
          onSearchChange(
            period === "custom"
              ? { period, from: typed.from, to: typed.to }
              : { period, from: null, to: null },
          );
        }}
      />
      {search.period === "custom" ? (
        <CustomRange
          from={typed.from}
          to={typed.to}
          today={today}
          onChange={onSearchChange}
        />
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <InputGroup className="col-span-2 h-10 sm:w-60">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search Employees"
            placeholder="Search name or Employee Id"
            maxLength={100}
            value={search.q}
            onChange={(event) => {
              onSearchChange({ q: event.target.value });
            }}
          />
        </InputGroup>
        <SimpleSelect
          label="Status"
          className="h-10 sm:w-40"
          value={typed.status ?? ALL}
          items={
            typed.from === typed.to
              ? STATUS_ITEMS
              : STATUS_ITEMS.filter((item) => item.value !== "not_marked")
          }
          onChange={(next) => {
            onSearchChange({
              status:
                next === ALL ? null : (next as AttendanceListSearch["status"]),
            });
          }}
        />
        {select(
          "Department",
          "All Departments",
          search.department,
          first?.departments ?? [],
          "No Department",
          (department) => {
            onSearchChange({ department });
          },
        )}
        {projectItems.length === 0
          ? null
          : select(
              "Project",
              "All Projects",
              search.project,
              projectItems,
              NO_PROJECT_NAME,
              (project) => {
                onSearchChange({ project });
              },
            )}
        {first?.canExport === true && rows.length > 0 ? (
          <a
            href={attendanceRegisterExportUrl(filter)}
            download
            className={buttonVariants({
              variant: "outline",
              className: "h-10 sm:ml-auto",
            })}
          >
            <Download aria-hidden="true" />
            Export Excel
          </a>
        ) : null}
      </div>
      <p className="text-muted-foreground flex flex-wrap gap-x-3 text-sm">
        <span>
          {count} {oneDay ? "Employee" : "day"}
          {count === 1 ? "" : "s"}
        </span>
        <span
          role="status"
          className="font-medium text-emerald-700 dark:text-emerald-400"
        >
          {message}
        </span>
      </p>
      <div
        className={cn(
          "space-y-3",
          JSON.stringify(typed) !== JSON.stringify(filter) &&
            "opacity-60 transition-opacity",
        )}
      >
        {rows.length > 0 ? (
          <Rows rows={rows} canTake={canTake} onOpen={onOpen} />
        ) : filtered || !oneDay ? (
          <HrmsEmpty
            icon={MagnifyingGlassIcon}
            tone="neutral"
            title={filtered ? "Nobody matches these filters" : "Nothing marked"}
            description={
              filtered
                ? "Change or clear a filter to see more."
                : "No attendance was marked in this period."
            }
          />
        ) : (
          <HrmsEmpty
            icon={UsersThreeIcon}
            tone="violet"
            title="No Employees on this day"
            description="Every active Employee you may see appears here from their joining date, on a Project or not."
            action={
              canAddEmployee ? (
                <Link
                  href="/app/staff/employees/new"
                  className={buttonVariants()}
                >
                  <UserPlus aria-hidden="true" />
                  Add Employee
                </Link>
              ) : undefined
            }
          />
        )}
        {hasNextPage ? (
          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              disabled={isFetchingNextPage}
              onClick={() => {
                void fetchNextPage();
              }}
            >
              {isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
