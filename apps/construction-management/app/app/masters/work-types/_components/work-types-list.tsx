"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { HammerIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { Plus } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import { cn } from "@repo/ui/lib/utils";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FormAlert } from "@/components/auth/form-alert";
import type { RecordActions } from "@/lib/record-actions";
import { fieldForCode } from "@/lib/server-errors";
import {
  useWorkTypeCommand,
  workTypesQuery,
  type WorkTypeItem,
} from "@/src/queries/work-types";

import {
  ConfirmDeleteDialog,
  MasterEmpty,
  MasterRow,
  MasterSearch,
  byName,
} from "@/app/app/_components/masters/master-list-parts";
import { WorkTypeDialog } from "./work-type-dialog";
import {
  MasterAddButtonSkeleton,
  MasterListPageSkeleton,
} from "@/app/app/_components/masters/masters-skeletons";

function errorMessage(error: unknown): string {
  return fieldForCode(error, {}).message;
}

/**
 * "3 Materials" under a Work Type's name; their names when the viewer can't
 * open Edit to read them.
 */
function detailsOf(item: WorkTypeItem, canUpdate: boolean): string {
  if (!canUpdate && item.materials.length > 0)
    return item.materials.map((material) => material.name).join(", ");
  const count = item.materials.length;
  return count === 0
    ? "No Materials"
    : `${String(count)} Material${count === 1 ? "" : "s"}`;
}

/**
 * Search by name, Add, and per row Edit / Disable / Enable /
 * Delete. The Default Work Type (RCC) is edited for its Materials only and
 * never deleted; disabled rows stay listed, muted. Each action shows only
 * when the Role allows it.
 */
export function WorkTypesList({ actions }: { actions: RecordActions }) {
  return (
    <Suspense
      fallback={
        <MasterListPageSkeleton
          title="Work Types"
          meta={WORK_TYPES_META}
          actions={
            actions.create ? (
              <MasterAddButtonSkeleton label="Add Work Type" />
            ) : undefined
          }
          details
        />
      }
    >
      <WorkTypesListContent actions={actions} />
    </Suspense>
  );
}

const WORK_TYPES_META = "What crews do, with the Materials they use.";

function WorkTypesListContent({ actions }: { actions: RecordActions }) {
  const { data } = useSuspenseQuery(workTypesQuery());
  const command = useWorkTypeCommand();
  const [query, setQuery] = useState("");
  /** Null closed, "new" adds, an item edits. */
  const [editing, setEditing] = useState<WorkTypeItem | "new" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WorkTypeItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [listError, setListError] = useState<string | undefined>();

  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.items
      .filter((item) => item.name.toLowerCase().includes(needle))
      .sort((a, b) => byName.compare(a.name, b.name));
  }, [data.items, query]);

  const addButton = actions.create ? (
    <Button
      type="button"
      onClick={() => {
        setEditing("new");
      }}
    >
      <Plus aria-hidden="true" />
      Add Work Type
    </Button>
  ) : undefined;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          back={{ label: "Masters", href: "/app/masters" }}
          title="Work Types"
          meta={WORK_TYPES_META}
          actions={addButton}
        />
        {data.items.length === 0 ? (
          <MasterEmpty
            icon={HammerIcon}
            tone="orange"
            title="No Work Types yet"
            description={
              actions.create
                ? "Add the kinds of work your crews do, like Column casting or Plastering."
                : undefined
            }
            action={addButton}
          />
        ) : (
          <div className="space-y-3">
            <MasterSearch
              label="Search Work Types"
              value={query}
              onChange={setQuery}
            />
            <FormAlert message={listError} />
            {items.length === 0 ? (
              <EmptyState
                icon={MagnifyingGlassIcon}
                tone="neutral"
                title={`No Work Type matches “${query.trim()}”.`}
                className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
              />
            ) : (
              <ul
                aria-label="Work Types"
                className="bg-card divide-y rounded-xl border"
              >
                {items.map((item) => (
                  <MasterRow
                    key={item.id}
                    name={item.name}
                    details={
                      <p
                        className={cn(
                          "text-muted-foreground text-sm",
                          actions.update && "truncate",
                        )}
                      >
                        {detailsOf(item, actions.update)}
                      </p>
                    }
                    isSeed={item.isSeed}
                    disabled={item.disabled}
                    busy={
                      command.isPending &&
                      "id" in command.variables &&
                      command.variables.id === item.id
                    }
                    editLabel="Edit"
                    onEdit={
                      actions.update
                        ? () => {
                            setEditing(item);
                          }
                        : undefined
                    }
                    onToggle={
                      actions.update
                        ? () => {
                            setListError(undefined);
                            command.mutate(
                              {
                                kind: item.disabled ? "enable" : "disable",
                                id: item.id,
                              },
                              {
                                onError: (error) => {
                                  setListError(errorMessage(error));
                                },
                              },
                            );
                          }
                        : undefined
                    }
                    onDelete={
                      item.isSeed || !actions.delete
                        ? undefined
                        : () => {
                            setDeleteError(undefined);
                            setPendingDelete(item);
                          }
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {editing != null ? (
        <WorkTypeDialog
          item={editing === "new" ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
      <ConfirmDeleteDialog
        name={pendingDelete?.name ?? null}
        description="It will no longer be offered on worksheets. A Work Type that Daily Worksheets use cannot be deleted; disable it instead."
        error={deleteError}
        pending={command.isPending}
        onClose={() => {
          setPendingDelete(null);
        }}
        onConfirm={() => {
          if (pendingDelete == null) return;
          command.mutate(
            { kind: "delete", id: pendingDelete.id },
            {
              onSuccess: () => {
                setPendingDelete(null);
              },
              onError: (error) => {
                setDeleteError(errorMessage(error));
              },
            },
          );
        }}
      />
    </div>
  );
}
