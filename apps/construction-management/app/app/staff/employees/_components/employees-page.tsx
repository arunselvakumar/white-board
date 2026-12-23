"use client";

import { useCompanyAuth } from "@repo/auth/construction/react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { MagnifyingGlassIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import {
  ArrowRightLeft,
  CircleDot,
  CircleOff,
  Download,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { createParser, useQueryState } from "nuqs";
import {
  type ReactNode,
  Suspense,
  useDeferredValue,
  useState,
  useTransition,
} from "react";
import { z } from "zod";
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
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EmptyState } from "@repo/ui/components/empty-state";
import { FilterTabs, type FilterTab } from "@repo/ui/components/filter-tabs";
import { Input } from "@repo/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { cn } from "@repo/ui/lib/utils";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { formatPaise } from "@/components/money/money-input";
import type { RecordActions } from "@/lib/record-actions";
import { fieldForCode } from "@/lib/server-errors";
import { EMPLOYEES_PATH, employeePagePath } from "@/lib/staff-nav";
import { departmentsQuery } from "@/src/queries/departments";
import {
  employeeExportUrl,
  employeesQuery,
  useEmployeeCommand,
  type EmployeeListFilter,
  type EmployeeResponse,
} from "@/src/queries/employees";
import { gradeText, gradesQuery } from "@/src/queries/grades";
import { lookupListQuery } from "@/src/queries/masters";
import { projectOptionsQuery } from "@/src/queries/projects";
import { rolesQuery } from "@/src/queries/roles";

import { ImportDialog } from "./import-dialog";
import { ProjectChips } from "./employee-projects";
import {
  TransferDialog,
  localToday,
  type TransferTarget,
} from "./transfer-dialog";
import { TransferHistorySheet, formatDate } from "./transfer-history-sheet";
import { EmployeeRowsSkeleton } from "./employees-skeletons";
import { rolesUnder } from "./role-choices";

const STATUS_FILTERS: FilterTab<EmployeeListFilter["status"]>[] = [
  { value: "all", label: "All", icon: LayoutGrid },
  { value: "active", label: "Active", icon: CircleDot },
  { value: "inactive", label: "Inactive", icon: CircleOff },
];

const ALL = "all";

/** A Role id in the address, as a Role's list links here (ADR CM-0073); anything else is no filter. */
const roleIdParam = createParser({
  parse: (value) => z.uuid().safeParse(value).data ?? null,
  serialize: String,
});

function FilterSelect({
  label,
  allLabel,
  value,
  items,
  onChange,
}: {
  label: string;
  allLabel: string;
  value: string | null;
  items: { id: string; name: string }[];
  onChange: (value: string | null) => void;
}) {
  const choices = [
    { value: ALL, label: allLabel },
    ...items.map((item) => ({ value: item.id, label: item.name })),
  ];
  return (
    <Select
      items={choices}
      value={value ?? ALL}
      onValueChange={(next) => {
        onChange(next == null || next === ALL ? null : next);
      }}
    >
      <SelectTrigger aria-label={label} className="w-full sm:w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        aria-label={label}
      >
        {choices.map((choice) => (
          <SelectItem key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * What the viewer's Role allows on Employees. Transfer is its own flag, on
 * a Project's Employees (`labour.labour`).
 */
export type EmployeeActions = RecordActions & { transfer: boolean };

/**
 * The Employees register by Project, Department, Role and Grade, with
 * transfer and import. Each action shows only when the Role allows it.
 */
export function EmployeesPage({ actions }: { actions: EmployeeActions }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<EmployeeListFilter["status"]>("all");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [roleId, setRoleId] = useQueryState("roleId", roleIdParam);
  const [gradeId, setGradeId] = useState<string | null>(null);
  const [cursor, setCursor] = useState<EmployeeListFilter["cursor"]>(null);
  // A link can change the Role without remounting the page, as the menu's
  // Employees does; the cursor belongs to the list it was read from.
  const [cursorRoleId, setCursorRoleId] = useState(roleId);
  if (roleId !== cursorRoleId) {
    setCursorRoleId(roleId);
    setCursor(null);
  }
  const [importing, setImporting] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const projects = useQuery(projectOptionsQuery);
  const categories = useQuery(lookupListQuery("labour-categories"));
  const departments = useQuery(departmentsQuery);
  const roles = useQuery(rolesQuery);
  const grades = useQuery(gradesQuery);
  // With a Department chosen, Role offers only the Roles under it.
  const roleItems =
    departmentId == null
      ? [...(roles.data ?? [])].sort((a, b) => a.name.localeCompare(b.name))
      : rolesUnder(roles.data ?? [], departmentId);
  // The address may name a Role before the list has it, or one that is gone.
  const roleListed =
    roleId == null || roleItems.some((role) => role.id === roleId);

  const filter = {
    search: deferredSearch,
    status,
    projectId,
    categoryId,
    roleId,
    departmentId,
    gradeId,
  };
  // Filter and page changes keep the old rows on screen, dimmed (ADR-0047).
  const [isPending, startTransition] = useTransition();
  const set =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      startTransition(() => {
        setter(value);
        setCursor(null);
      });
    };

  const addLink = actions.create ? (
    <Link href={`${EMPLOYEES_PATH}/new`} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      Add Employee
    </Link>
  ) : undefined;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-5xl space-y-6">
        <PageHeader
          title="Employees"
          meta="Your own people on site: Role, wages, Projects and transfers."
          actions={
            <div className="flex flex-wrap gap-2">
              {actions.create ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setImporting(true);
                  }}
                >
                  <Upload aria-hidden="true" />
                  Import
                </Button>
              ) : null}
              <a
                href={employeeExportUrl(filter)}
                download
                className={buttonVariants({ variant: "outline" })}
              >
                <Download aria-hidden="true" />
                Export
              </a>
              {addLink}
            </div>
          }
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <InputGroup className="sm:max-w-xs">
            <InputGroupAddon>
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search Employees"
              placeholder="Search name, Employee Id or mobile"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                startTransition(() => {
                  setCursor(null);
                });
              }}
            />
          </InputGroup>
          <FilterTabs
            aria-label="Status"
            items={STATUS_FILTERS}
            value={status}
            onValueChange={set(setStatus)}
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <FilterSelect
            label="Project"
            allLabel="All Projects"
            value={projectId}
            items={projects.data?.items ?? []}
            onChange={set(setProjectId)}
          />
          <FilterSelect
            label="Labour Category"
            allLabel="All categories"
            value={categoryId}
            items={categories.data?.items ?? []}
            onChange={set(setCategoryId)}
          />
          <FilterSelect
            label="Department"
            allLabel="All Departments"
            value={departmentId}
            items={departments.data?.items ?? []}
            onChange={(next) => {
              startTransition(() => {
                setDepartmentId(next);
                // A Role under another Department would match no one.
                if (
                  next != null &&
                  roleId != null &&
                  !rolesUnder(roles.data ?? [], next).some(
                    (role) => role.id === roleId,
                  )
                )
                  void setRoleId(null);
                setCursor(null);
              });
            }}
          />
          <FilterSelect
            label="Role"
            allLabel="All Roles"
            value={roleId}
            items={
              roleListed
                ? roleItems
                : [
                    {
                      id: roleId,
                      name: roles.isPending ? "Loading…" : "Unknown Role",
                    },
                    ...roleItems,
                  ]
            }
            onChange={set((next: string | null) => {
              void setRoleId(next);
            })}
          />
          {(grades.data?.items.length ?? 0) > 0 && (
            <FilterSelect
              label="Grade"
              allLabel="All Grades"
              value={gradeId}
              items={grades.data?.items ?? []}
              onChange={set(setGradeId)}
            />
          )}
        </div>
        <Suspense fallback={<EmployeeRowsSkeleton />}>
          <EmployeeRows
            actions={actions}
            filter={{ ...filter, cursor }}
            onPage={(next) => {
              startTransition(() => {
                setCursor(next);
              });
            }}
            addLink={addLink}
            className={cn(isPending && "opacity-60 transition-opacity")}
            onImport={() => {
              setImporting(true);
            }}
          />
        </Suspense>
        {actions.create ? (
          <ImportDialog open={importing} onOpenChange={setImporting} />
        ) : null}
      </div>
    </div>
  );
}

type ConfirmKind = "activate" | "deactivate" | "delete";

const CONFIRM: Record<
  ConfirmKind,
  { title: (name: string) => string; body: string; action: string }
> = {
  activate: {
    title: (name) => `Activate ${name}?`,
    body: "They come back on the attendance screen of their Project. Their leaving date is removed, and their experience here counts from the joining date again.",
    action: "Activate",
  },
  deactivate: {
    title: (name) => `Deactivate ${name}?`,
    body: "They leave the attendance screen, and their experience here stops on the leaving date. Their attendance, payments and balance stay.",
    action: "Deactivate",
  },
  delete: {
    title: (name) => `Delete ${name}?`,
    body: "Only an Employee with no attendance and no payments can be deleted. Deactivate someone who has worked for you instead. Their sign-in, if any, goes too.",
    action: "Delete",
  },
};

function wageText(employee: EmployeeResponse): string {
  if (employee.wageType === "daily")
    return employee.wagePerDay == null
      ? "Daily"
      : `${formatPaise(employee.wagePerDay)} / day`;
  return employee.wagePerMonth == null
    ? "Monthly"
    : `${formatPaise(employee.wagePerMonth)} / month`;
}

function EmployeeRows({
  actions,
  filter,
  onPage,
  addLink,
  onImport,
  className,
}: {
  actions: EmployeeActions;
  filter: EmployeeListFilter;
  onPage: (cursor: EmployeeListFilter["cursor"]) => void;
  /** Absent when the viewer may not add. */
  addLink: ReactNode;
  onImport: () => void;
  className?: string;
}) {
  const { data } = useSuspenseQuery(employeesQuery(filter));
  const { role } = useCompanyAuth();
  const command = useEmployeeCommand();
  const [selected, setSelected] = useState<Map<string, TransferTarget>>(
    new Map(),
  );
  const [transferring, setTransferring] = useState<TransferTarget[] | null>(
    null,
  );
  const [history, setHistory] = useState<EmployeeResponse | null>(null);
  // Kept after the dialog closes so its text stays while it animates out.
  const [pending, setPending] = useState<{
    kind: ConfirmKind;
    employee: EmployeeResponse;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [leavingDate, setLeavingDate] = useState("");
  const [error, setError] = useState<{
    field: "leavingDate" | null;
    message: string;
  } | null>(null);

  const filtered =
    filter.search.trim().length > 0 ||
    filter.status !== "all" ||
    filter.projectId != null ||
    filter.categoryId != null ||
    filter.departmentId != null ||
    filter.roleId != null ||
    filter.gradeId != null;
  if (data.items.length === 0)
    return (
      <EmptyState
        icon={filtered ? MagnifyingGlassIcon : UsersThreeIcon}
        tone={filtered ? "neutral" : "violet"}
        title={filtered ? "No Employees match" : "No Employees yet"}
        description={
          filtered
            ? "Try another name, status, Project, category, Department, Role or Grade."
            : actions.create
              ? "Add the people on your own roll with their Role and wage, or import them from Excel."
              : undefined
        }
        className="bg-card border"
        actions={
          filtered || !actions.create ? undefined : (
            <>
              {addLink}
              <Button type="button" variant="outline" onClick={onImport}>
                <Upload aria-hidden="true" />
                Import from Excel
              </Button>
            </>
          )
        }
      />
    );

  const showBalance = data.items.some((item) => item.balance != null);
  const pageIds = data.items.map((item) => item.id);
  const allSelected = pageIds.every((id) => selected.has(id));
  const toggle = (employee: EmployeeResponse, on: boolean) => {
    setSelected((current) => {
      const next = new Map(current);
      if (on) next.set(employee.id, employee);
      else next.delete(employee.id);
      return next;
    });
  };
  const confirm = pending == null ? null : CONFIRM[pending.kind];

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          {data.total} {data.total === 1 ? "Employee" : "Employees"}
          {selected.size > 0 && ` · ${String(selected.size)} selected`}
        </p>
        {selected.size > 0 && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelected(new Map());
              }}
            >
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setTransferring([...selected.values()]);
              }}
            >
              <ArrowRightLeft aria-hidden="true" />
              Transfer selected
            </Button>
          </div>
        )}
      </div>
      <div className="bg-card rounded-lg border">
        <Table aria-label="Employees">
          <TableHeader>
            <TableRow>
              {/* Ticked rows are transferred together. */}
              {actions.transfer ? (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={allSelected}
                    onCheckedChange={(on) => {
                      for (const item of data.items) toggle(item, on);
                    }}
                  />
                </TableHead>
              ) : null}
              <TableHead>Name</TableHead>
              <TableHead>Employee Id</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead>Projects</TableHead>
              <TableHead>Wage</TableHead>
              {showBalance && (
                <TableHead className="text-right">Balance</TableHead>
              )}
              <TableHead>Status</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((employee) => (
              <TableRow
                key={employee.id}
                data-state={selected.has(employee.id) ? "selected" : undefined}
              >
                {actions.transfer ? (
                  <TableCell>
                    <Checkbox
                      aria-label={`Select ${employee.name}`}
                      checked={selected.has(employee.id)}
                      onCheckedChange={(on) => {
                        toggle(employee, on);
                      }}
                    />
                  </TableCell>
                ) : null}
                <TableCell className="font-medium">
                  <Link
                    href={employeePagePath(employee.id)}
                    className="hover:underline"
                  >
                    {employee.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {employee.employeeCode ?? "—"}
                </TableCell>
                <TableCell>
                  <ul className="space-y-1.5">
                    {[
                      { ...employee.role, department: employee.department },
                      ...employee.additionalRoles,
                    ].map((role) => (
                      <li key={role.id}>
                        {role.name}
                        {role.department == null ? null : (
                          <span className="text-muted-foreground block text-xs">
                            {role.department.name}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {gradeText(employee.grade, employee.gradeLevel) ?? "—"}
                </TableCell>
                <TableCell>
                  <ProjectChips projects={employee.projects} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {wageText(employee)}
                </TableCell>
                {showBalance && (
                  <TableCell className="text-right tabular-nums">
                    {employee.balance == null
                      ? "—"
                      : formatPaise(employee.balance)}
                  </TableCell>
                )}
                <TableCell>
                  {employee.isActive ? (
                    <Badge variant="secondary">Active</Badge>
                  ) : (
                    <>
                      <Badge variant="outline">Inactive</Badge>
                      {employee.leavingDate == null ? null : (
                        <p className="text-muted-foreground mt-1 text-xs whitespace-nowrap">
                          Left {formatDate(employee.leavingDate)}
                        </p>
                      )}
                    </>
                  )}
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Actions for ${employee.name}`}
                        />
                      }
                    >
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      {/* Only the Owner edits the Owner's Employee, which is
                          never made Inactive or deleted (ADR CM-0062 §4). */}
                      {actions.update &&
                      (!employee.isOwner || role === "owner") ? (
                        <DropdownMenuItem
                          render={<Link href={employeePagePath(employee.id)} />}
                        >
                          Edit
                        </DropdownMenuItem>
                      ) : null}
                      {actions.transfer ? (
                        <DropdownMenuItem
                          onClick={() => {
                            setTransferring([employee]);
                          }}
                        >
                          Transfer
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem
                        onClick={() => {
                          setHistory(employee);
                        }}
                      >
                        Transfer history
                      </DropdownMenuItem>
                      {actions.update && !employee.isOwner ? (
                        <DropdownMenuItem
                          onClick={() => {
                            const today = localToday();
                            setError(null);
                            setLeavingDate(
                              today < employee.joiningDate
                                ? employee.joiningDate
                                : today,
                            );
                            setPending({
                              kind: employee.isActive
                                ? "deactivate"
                                : "activate",
                              employee,
                            });
                            setConfirming(true);
                          }}
                        >
                          {employee.isActive ? "Deactivate" : "Activate"}
                        </DropdownMenuItem>
                      ) : null}
                      {actions.delete && !employee.isOwner ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => {
                              setError(null);
                              setPending({ kind: "delete", employee });
                              setConfirming(true);
                            }}
                          >
                            Delete
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {(data.prevCursor != null || data.nextCursor != null) && (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={data.prevCursor == null}
            onClick={() => {
              if (data.prevCursor != null) onPage({ before: data.prevCursor });
            }}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.nextCursor == null}
            onClick={() => {
              if (data.nextCursor != null) onPage({ after: data.nextCursor });
            }}
          >
            Next
          </Button>
        </div>
      )}
      <TransferDialog
        employees={transferring ?? []}
        fromProjectId={filter.projectId}
        open={transferring != null}
        onOpenChange={(open) => {
          if (!open) setTransferring(null);
        }}
        onTransferred={() => {
          setSelected(new Map());
        }}
      />
      <TransferHistorySheet
        employee={history}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending != null && confirm?.title(pending.employee.name)}
            </AlertDialogTitle>
            <AlertDialogDescription>{confirm?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          {pending?.kind === "deactivate" && (
            <div className="space-y-1.5">
              <Label htmlFor="employee-leaving-date" required>
                Leaving date
              </Label>
              <Input
                id="employee-leaving-date"
                type="date"
                className="h-10"
                value={leavingDate}
                aria-required
                aria-invalid={error?.field === "leavingDate"}
                onChange={(event) => {
                  setLeavingDate(event.target.value);
                }}
              />
              <p className="text-muted-foreground text-xs">
                Their last day with you.
              </p>
              <FieldError
                message={
                  error?.field === "leavingDate" ? error.message : undefined
                }
              />
            </div>
          )}
          <FormAlert
            message={error?.field == null ? error?.message : undefined}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant={pending?.kind === "delete" ? "destructive" : "default"}
              disabled={command.isPending}
              onClick={() => {
                if (pending == null) return;
                const { kind, employee } = pending;
                command.mutate(
                  kind === "deactivate"
                    ? { kind, id: employee.id, leavingDate }
                    : { kind, id: employee.id },
                  {
                    onSuccess: () => {
                      setConfirming(false);
                    },
                    onError: (caught) => {
                      setError(
                        fieldForCode(caught, {
                          LEAVING_DATE_INVALID: "leavingDate",
                          LEAVING_DATE_BEFORE_ATTENDANCE: "leavingDate",
                        } as const),
                      );
                    },
                  },
                );
              }}
            >
              {confirm?.action}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
