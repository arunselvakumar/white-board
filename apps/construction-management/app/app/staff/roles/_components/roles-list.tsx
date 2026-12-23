"use client";

import {
  usePrefetchQuery,
  useQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  MagnifyingGlassIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react/ssr";
import {
  ChevronRight,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EmptyState } from "@repo/ui/components/empty-state";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { cn } from "@repo/ui/lib/utils";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FormAlert } from "@/components/auth/form-alert";
import { groupRoles, type RoleGroup } from "@/lib/role-groups";
import { fieldForCode } from "@/lib/server-errors";
import {
  addRolePath,
  duplicateRolePath,
  employeeCount,
  roleCount,
  rolePath,
} from "@/lib/staff-nav";
import { departmentsQuery } from "@/src/queries/departments";
import { QueryHttpError, isPermissionDenied } from "@/src/queries/http";
import { rolesQuery, useDeleteRole, type Role } from "@/src/queries/roles";

import {
  departmentKeyOf,
  setDepartmentOpen,
  setOpenDepartments,
  takeScrollTo,
  useForgetSavedRoleOnLeave,
  useRolesView,
} from "./open-departments";
import type { RoleActions } from "./role-actions";
import { RoleEmployeesSheet } from "./role-employees-sheet";
import { RolesListSkeleton } from "./roles-list-skeleton";

export const ROLES_META =
  "A Role is what its Employees may do when they sign in. Editing a Role changes access for everyone on it.";

/** Why a Role cannot be deleted yet, or null when it can. */
function deleteBlockedReason(role: Role): string | null {
  if (role.isSeed) return "Default Roles cannot be deleted.";
  if (role.employeeCount === 0) return null;
  return `${employeeCount(role.employeeCount)} on it. Move them to another Role first.`;
}

/** How many Employees a ROLE_IN_USE refusal says are on the Role, if it says. */
function inUseOf(error: unknown): number | null {
  if (!(error instanceof QueryHttpError) || error.code !== "ROLE_IN_USE")
    return null;
  const details = error.details;
  if (typeof details !== "object" || details == null) return null;
  const value = (details as Record<string, unknown>)["employeeCount"];
  return typeof value === "number" ? value : null;
}

function AddRoleLink() {
  return (
    <Link href={addRolePath(null)} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      Add Role
    </Link>
  );
}

/** How many are on a Role; a button that lists them when the viewer may read Employees. */
function RoleEmployeeCount({
  role,
  onOpen,
  className,
}: {
  role: Role;
  /** Null when the viewer may not read Employees. */
  onOpen: (() => void) | null;
  className?: string;
}) {
  if (role.employeeCount === 0 || onOpen == null)
    return (
      <p
        className={cn("text-muted-foreground text-sm tabular-nums", className)}
      >
        {role.employeeCount === 0
          ? "No Employees"
          : employeeCount(role.employeeCount)}
      </p>
    );
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-haspopup="dialog"
      aria-label={`${employeeCount(role.employeeCount)} on ${role.name}`}
      onClick={onOpen}
      className={cn("shrink-0 tabular-nums", className)}
    >
      <Users aria-hidden="true" />
      {employeeCount(role.employeeCount)}
      <ChevronRight aria-hidden="true" className="text-muted-foreground" />
    </Button>
  );
}

function RoleRow({
  role,
  added,
  actions,
  onShowEmployees,
  onDelete,
}: {
  role: Role;
  /** Added just now: marked New. */
  added: boolean;
  actions: RoleActions;
  onShowEmployees: () => void;
  onDelete: () => void;
}) {
  const openEmployees = actions.employees ? onShowEmployees : null;
  const router = useRouter();
  const blocked = deleteBlockedReason(role);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (takeScrollTo(role)) row.current?.scrollIntoView({ block: "nearest" });
  }, [role]);
  return (
    <li ref={row} className="flex scroll-my-6 items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={rolePath(role.id)}
            className="text-foreground truncate font-medium hover:underline"
          >
            {role.name}
          </Link>
          {role.isOwner ? (
            <Badge variant="secondary">Owner</Badge>
          ) : role.isSeed ? (
            <Badge variant="secondary">Default</Badge>
          ) : null}
          {added ? <Badge>New</Badge> : null}
        </div>
        {role.description != null && role.description !== "" ? (
          <p className="text-muted-foreground line-clamp-2 text-sm">
            {role.description}
          </p>
        ) : null}
        {/* On a phone the count sits under the name. */}
        <RoleEmployeeCount
          role={role}
          onOpen={openEmployees}
          className="mt-1 sm:hidden"
        />
      </div>
      <RoleEmployeeCount
        role={role}
        onOpen={openEmployees}
        className="max-sm:hidden"
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${role.name}`}
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onClick={() => {
              router.push(rolePath(role.id));
            }}
          >
            {actions.update && !role.isOwner ? "Edit" : "View"}
          </DropdownMenuItem>
          {/* The Owner Role is fixed and has no matrix to copy (ADR CM-0062 §3). */}
          {actions.create && !role.isOwner ? (
            // Opens Add Role filled in from this Role; nothing is saved yet (ADR CM-0066).
            <DropdownMenuItem
              onClick={() => {
                router.push(duplicateRolePath(role.id));
              }}
            >
              Duplicate
            </DropdownMenuItem>
          ) : null}
          {actions.delete && !role.isOwner ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={blocked != null}
                onClick={onDelete}
                className="flex-col items-start gap-0.5"
              >
                <span>Delete</span>
                {blocked != null ? (
                  <span className="text-muted-foreground text-xs font-normal">
                    {blocked}
                  </span>
                ) : null}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** One Department, or No department: a row that opens onto its Roles. */
function DepartmentSection({
  group,
  open,
  onOpenChange,
  addedRoleId,
  actions,
  onShowEmployees,
  onDelete,
}: {
  group: RoleGroup<Role>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addedRoleId: string | null;
  actions: RoleActions;
  onShowEmployees: (role: Role) => void;
  onDelete: (role: Role) => void;
}) {
  const id = useId();
  const { department, roles } = group;
  const name = department?.name ?? "No department";
  return (
    <section
      aria-labelledby={`${id}-name`}
      className="bg-card overflow-hidden rounded-xl border"
    >
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div className="flex items-center gap-2 p-2 sm:pr-3">
          <h2 className="min-w-0 flex-1">
            <CollapsibleTrigger
              aria-labelledby={`${id}-name ${id}-count`}
              aria-describedby={open ? undefined : `${id}-preview`}
              render={
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-12 w-full justify-start gap-3 px-2 py-1.5 text-left font-normal not-hover:aria-expanded:bg-transparent [&[data-panel-open]>svg]:rotate-90"
                />
              }
            >
              <ChevronRight
                aria-hidden="true"
                className="transition-transform"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2 whitespace-normal">
                  <span id={`${id}-name`} className="text-base font-semibold">
                    {name}
                  </span>
                  <span
                    id={`${id}-count`}
                    className="text-muted-foreground text-sm"
                  >
                    {roleCount(roles.length)}
                  </span>
                </span>
                {open ? null : (
                  <span
                    id={`${id}-preview`}
                    className="text-muted-foreground block truncate text-sm"
                  >
                    {roles.length === 0
                      ? "No Roles yet"
                      : roles.map((role) => role.name).join(", ")}
                  </span>
                )}
              </span>
            </CollapsibleTrigger>
          </h2>
          {actions.create ? (
            <Link
              href={addRolePath(department?.id ?? null)}
              aria-label={
                department == null
                  ? "Add Role under no department"
                  : `Add Role under ${name}`
              }
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "max-sm:size-10 max-sm:px-0",
              )}
            >
              <Plus aria-hidden="true" />
              <span className="max-sm:hidden">Add Role</span>
            </Link>
          ) : null}
        </div>
        <CollapsibleContent>
          {roles.length === 0 ? (
            <p className="text-muted-foreground border-t px-4 py-5 text-sm">
              No Roles under {name} yet.
            </p>
          ) : (
            <ul aria-label={`${name} Roles`} className="divide-y border-t">
              {roles.map((role) => (
                <RoleRow
                  key={role.id}
                  role={role}
                  added={role.id === addedRoleId}
                  actions={actions}
                  onShowEmployees={() => {
                    onShowEmployees(role);
                  }}
                  onDelete={() => {
                    onDelete(role);
                  }}
                />
              ))}
            </ul>
          )}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

/** Role Management (ADR CM-0030): the Company's Roles, by Department (ADR CM-0069). */
export function RolesList({ actions }: { actions: RoleActions }) {
  return (
    <Suspense
      fallback={
        <RolesListSkeleton
          meta={ROLES_META}
          actions={actions.create ? <AddRoleLink /> : undefined}
        />
      }
    >
      <RolesListContent actions={actions} />
    </Suspense>
  );
}

function RolesListContent({ actions }: { actions: RoleActions }) {
  usePrefetchQuery(departmentsQuery);
  const { data } = useSuspenseQuery(rolesQuery);
  const departments = useQuery(departmentsQuery);
  const view = useRolesView();
  useForgetSavedRoleOnLeave();
  const remove = useDeleteRole();
  const [query, setQuery] = useState("");
  /** The Role whose Employees the panel lists. */
  const [listed, setListed] = useState<Role | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Role | null>(null);
  const [deleteError, setDeleteError] = useState<string | undefined>();

  const groups = useMemo(
    () => groupRoles(data, departments.data?.items ?? [], query),
    [data, departments.data, query],
  );
  const searching = query.trim() !== "";
  const keys = groups.map((group) => departmentKeyOf(group.department));
  const allOpen = keys.every((key) => view.open.has(key));

  const addLink = actions.create ? <AddRoleLink /> : null;

  // Once a read has failed, the Roles show while it is tried again. A new
  // try, as Retry makes, is pending again with no failures counted.
  if (
    departments.isPending &&
    departments.failureCount === 0 &&
    !departments.isFetchedAfterMount
  )
    return (
      <RolesListSkeleton meta={ROLES_META} actions={addLink ?? undefined} />
    );

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          title="Role Management"
          meta={ROLES_META}
          actions={addLink}
        />
        {data.length === 0 ? (
          <EmptyState
            icon={ShieldCheckIcon}
            tone="violet"
            title="No Roles yet"
            description="Make a Role for each kind of work, like Site Engineer or Accountant, and tick what it may do."
            className="bg-card border"
            actions={addLink}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <InputGroup className="sm:max-w-xs">
                <InputGroupAddon>
                  <Search aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label="Search Roles"
                  placeholder="Search Roles"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                  }}
                />
              </InputGroup>
              {searching ? null : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpenDepartments(allOpen ? [] : keys);
                  }}
                >
                  {allOpen ? "Collapse all" : "Expand all"}
                </Button>
              )}
            </div>
            {/* A Role that may not read Departments still sees those its Roles are under. */}
            {departments.isError && !isPermissionDenied(departments.error) ? (
              <div
                role="alert"
                className="text-destructive flex flex-wrap items-center gap-x-2 text-sm"
              >
                Your departments did not load, so ones without Roles are not
                listed.
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="h-auto px-0"
                  disabled={departments.isFetching}
                  onClick={() => {
                    void departments.refetch();
                  }}
                >
                  <RefreshCw aria-hidden />
                  {departments.isFetching ? "Retrying…" : "Retry"}
                </Button>
              </div>
            ) : null}
            {groups.length === 0 ? (
              <EmptyState
                icon={MagnifyingGlassIcon}
                tone="neutral"
                title={`No Role matches “${query.trim()}”.`}
                className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
              />
            ) : (
              groups.map((group) => {
                const key = departmentKeyOf(group.department);
                return (
                  <DepartmentSection
                    key={key}
                    group={group}
                    open={searching || view.open.has(key)}
                    onOpenChange={(open) => {
                      if (!searching) setDepartmentOpen(key, open);
                    }}
                    addedRoleId={view.addedRoleId}
                    actions={actions}
                    onShowEmployees={setListed}
                    onDelete={(role) => {
                      setDeleteError(undefined);
                      setPendingDelete(role);
                    }}
                  />
                );
              })
            )}
          </div>
        )}
      </div>
      <RoleEmployeesSheet
        role={listed}
        canUpdateRole={actions.update}
        onClose={() => {
          setListed(null);
        }}
      />
      <AlertDialog
        open={pendingDelete != null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {pendingDelete?.name ?? "this Role"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              It will no longer be offered on Add Employee. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormAlert message={deleteError} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={remove.isPending || deleteError != null}
              onClick={() => {
                if (pendingDelete == null) return;
                remove.mutate(pendingDelete.id, {
                  onSuccess: () => {
                    setPendingDelete(null);
                  },
                  onError: (error) => {
                    // Someone was put on it after the list loaded.
                    const inUse = inUseOf(error);
                    setDeleteError(
                      inUse == null
                        ? fieldForCode(error, {}).message
                        : `${employeeCount(inUse)} on this Role now. Move them to another Role first.`,
                    );
                  },
                });
              }}
            >
              Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
