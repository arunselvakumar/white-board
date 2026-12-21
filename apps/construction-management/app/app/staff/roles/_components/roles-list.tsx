"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import {
  MagnifyingGlassIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react/ssr";
import { Building2, MoreHorizontal, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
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

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FormAlert } from "@/components/auth/form-alert";
import { MasterListPageSkeleton } from "@/app/app/_components/masters/masters-skeletons";
import { fieldForCode } from "@/lib/server-errors";
import { ROLES_PATH, employeeCount, rolePath } from "@/lib/staff-nav";
import { QueryHttpError } from "@/src/queries/http";
import {
  rolesQuery,
  useDeleteRole,
  useDuplicateRole,
  type Role,
} from "@/src/queries/roles";

import type { RoleActions } from "./role-actions";

export const ROLES_META =
  "A Role is what its Employees may do when they sign in. Editing a Role changes access for everyone on it.";

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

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
    <Link href={`${ROLES_PATH}/new`} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      Add Role
    </Link>
  );
}

function RoleRow({
  role,
  actions,
  busy,
  onDuplicate,
  onDelete,
}: {
  role: Role;
  actions: RoleActions;
  busy: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const blocked = deleteBlockedReason(role);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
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
          {role.department != null ? (
            <Badge variant="outline">
              <Building2 aria-hidden="true" />
              <span className="sr-only">Department: </span>
              {role.department.name}
            </Badge>
          ) : null}
        </div>
        {role.description != null && role.description !== "" ? (
          <p className="text-muted-foreground line-clamp-2 text-sm">
            {role.description}
          </p>
        ) : null}
        {/* On a phone the count sits under the name. */}
        <p className="text-muted-foreground text-xs sm:hidden">
          {employeeCount(role.employeeCount)}
        </p>
      </div>
      <p className="text-muted-foreground hidden w-40 shrink-0 text-right text-sm tabular-nums sm:block">
        {employeeCount(role.employeeCount)}
      </p>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={busy}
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
          {/* The Owner Role is fixed and has no matrix to copy (ADR CM-0061 §3). */}
          {actions.create && !role.isOwner ? (
            <DropdownMenuItem onClick={onDuplicate}>Duplicate</DropdownMenuItem>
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

/** Role Management (ADR CM-0030): the Company's Roles. */
export function RolesList({ actions }: { actions: RoleActions }) {
  return (
    <Suspense
      fallback={
        <MasterListPageSkeleton
          back={null}
          title="Role Management"
          meta={ROLES_META}
          actions={actions.create ? <AddRoleLink /> : undefined}
          details
        />
      }
    >
      <RolesListContent actions={actions} />
    </Suspense>
  );
}

function RolesListContent({ actions }: { actions: RoleActions }) {
  const { data } = useSuspenseQuery(rolesQuery);
  const duplicate = useDuplicateRole();
  const remove = useDeleteRole();
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Role | null>(null);
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [listError, setListError] = useState<string | undefined>();

  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data
      .filter(
        (item) =>
          item.name.toLowerCase().includes(needle) ||
          (item.description ?? "").toLowerCase().includes(needle) ||
          (item.department?.name ?? "").toLowerCase().includes(needle),
      )
      .sort((a, b) => byName.compare(a.name, b.name));
  }, [data, query]);

  const addLink = actions.create ? <AddRoleLink /> : null;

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
            <FormAlert message={listError} />
            {items.length === 0 ? (
              <EmptyState
                icon={MagnifyingGlassIcon}
                tone="neutral"
                title={`No Role matches “${query.trim()}”.`}
                className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
              />
            ) : (
              <ul
                aria-label="Roles"
                className="bg-card divide-y rounded-xl border"
              >
                {items.map((item) => (
                  <RoleRow
                    key={item.id}
                    role={item}
                    actions={actions}
                    busy={
                      duplicate.isPending && duplicate.variables === item.id
                    }
                    onDuplicate={() => {
                      setListError(undefined);
                      duplicate.mutate(item.id, {
                        onError: (error) => {
                          setListError(fieldForCode(error, {}).message);
                        },
                      });
                    }}
                    onDelete={() => {
                      setDeleteError(undefined);
                      setPendingDelete(item);
                    }}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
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
