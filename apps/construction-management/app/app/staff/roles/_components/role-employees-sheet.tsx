"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button, buttonVariants } from "@repo/ui/components/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/components/sheet";
import { ItemListSkeleton } from "@repo/ui/components/skeleton-kit";
import { cn } from "@repo/ui/lib/utils";

import { CheckInAvatar } from "@/app/app/_components/check-in/check-in-avatar";
import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import {
  employeeCount,
  employeePagePath,
  employeesOnRolePath,
  rolePath,
} from "@/lib/staff-nav";
import {
  roleEmployeesQuery,
  type EmployeeResponse,
} from "@/src/queries/employees";
import type { Role } from "@/src/queries/roles";

import { employeeLine, otherRolesLine } from "./role-employee-line";

function EmployeeRow({
  employee,
  roleId,
}: {
  employee: EmployeeResponse;
  roleId: string;
}) {
  const otherRoles = otherRolesLine(employee, roleId);
  return (
    <li>
      <Link
        href={employeePagePath(employee.id)}
        className="hover:bg-muted focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg px-2 py-3 outline-none focus-visible:ring-3"
      >
        <CheckInAvatar name={employee.name} photoUrl={employee.photoUrl} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-foreground font-medium">{employee.name}</span>
            {employee.isActive ? null : (
              <Badge variant="outline">Inactive</Badge>
            )}
          </span>
          <span className="text-muted-foreground block text-sm">
            {employeeLine(employee)}
          </span>
          {otherRoles == null ? null : (
            <span className="block text-sm">{otherRoles}</span>
          )}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
        />
      </Link>
    </li>
  );
}

function RoleEmployees({ role }: { role: Role }) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const query = useInfiniteQuery(roleEmployeesQuery(role.id, deferredSearch));
  const employees = query.data?.pages.flatMap((page) => page.items) ?? [];
  const searching = search.trim() !== "";
  // Until a search's own answer arrives, an earlier empty one says nothing about it.
  const settled =
    query.data != null && !query.isPlaceholderData && search === deferredSearch;
  return (
    <>
      <div className="px-4">
        <InputGroup>
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search Employees on this Role"
            placeholder="Search name, Employee Id or mobile"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </InputGroup>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2 pb-4">
        {!settled && !query.isError && employees.length === 0 ? (
          <ItemListSkeleton
            media="avatar"
            variant="default"
            rows={Math.min(Math.max(role.employeeCount, 1), 6)}
            label="Loading Employees"
          />
        ) : null}
        {query.isError ? (
          <div className="flex flex-wrap items-center gap-2 px-2">
            <FormAlert message={fieldForCode(query.error, {}).message} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={query.isFetching}
              onClick={() => {
                void (query.isFetchNextPageError
                  ? query.fetchNextPage()
                  : query.refetch());
              }}
            >
              {query.isFetching ? "Retrying…" : "Retry"}
            </Button>
          </div>
        ) : null}
        {settled && employees.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            {searching
              ? `No one on this Role matches “${search.trim()}”.`
              : "No Employees are on this Role now."}
          </p>
        ) : null}
        {employees.length === 0 ? null : (
          <ul
            aria-label={`Employees on ${role.name}`}
            className={cn(
              "divide-y",
              query.isPlaceholderData && "opacity-60 transition-opacity",
            )}
          >
            {employees.map((employee) => (
              <EmployeeRow
                key={employee.id}
                employee={employee}
                roleId={role.id}
              />
            ))}
          </ul>
        )}
        {query.hasNextPage && !query.isFetchNextPageError ? (
          <div className="px-2">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={query.isFetchingNextPage || query.isPlaceholderData}
              onClick={() => {
                void query.fetchNextPage();
              }}
            >
              {query.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}

/** Who is on a Role, main or not, in a panel from the right (ADR CM-0073). */
export function RoleEmployeesSheet({
  role,
  canUpdateRole,
  onClose,
}: {
  /** The Role whose Employees to list; null keeps the panel closed. */
  role: Role | null;
  /** Whether the link to the Role says Edit; left out on the Role's own page, which has no link. */
  canUpdateRole?: boolean;
  onClose: () => void;
}) {
  // Keep the list on screen while the panel slides closed.
  const [last, setLast] = useState(role);
  if (role != null && role !== last) setLast(role);
  const shown = role ?? last;
  return (
    <Sheet
      open={role != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="w-full data-[side=right]:w-full sm:max-w-md data-[side=right]:sm:max-w-md">
        {shown == null ? null : (
          <>
            <SheetHeader className="min-w-0 pr-12 pb-0">
              <SheetTitle className="text-lg font-semibold">
                {shown.name}
              </SheetTitle>
              <SheetDescription>
                {shown.department == null ? "" : `${shown.department.name} · `}
                {employeeCount(shown.employeeCount)}
              </SheetDescription>
            </SheetHeader>
            <RoleEmployees key={shown.id} role={shown} />
            <SheetFooter className="flex-row flex-wrap border-t">
              <Link
                href={employeesOnRolePath(shown.id)}
                className={cn(buttonVariants({ variant: "outline" }), "flex-1")}
              >
                Open in Employees
              </Link>
              {canUpdateRole == null ? null : (
                <Link
                  href={rolePath(shown.id)}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "flex-1",
                  )}
                >
                  {canUpdateRole && !shown.isOwner ? "Edit Role" : "View Role"}
                </Link>
              )}
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
