"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { Plus } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FormAlert } from "@/components/auth/form-alert";
import type { RecordActions } from "@/lib/record-actions";
import { fieldForCode } from "@/lib/server-errors";
import {
  lookupListQuery,
  useLookupCommand,
  type LookupItem,
} from "@/src/queries/masters";

import { LookupNameDialog } from "./lookup-name-dialog";
import {
  LABOUR_CATEGORIES_SCREEN,
  SKILL_LABELS,
  type LookupScreenConfig,
} from "@/app/app/_components/masters/lookup-screens";
import {
  ConfirmDeleteDialog,
  MasterEmpty,
  MasterRow,
  MasterSearch,
  byName,
} from "@/app/app/_components/masters/master-list-parts";
import {
  MasterAddButtonSkeleton,
  MasterListPageSkeleton,
} from "@/app/app/_components/masters/masters-skeletons";

function errorMessage(error: unknown): string {
  return fieldForCode(error, {}).message;
}

/**
 * A name-only masters list: search, Add, and per row Rename / Disable /
 * Enable / Delete. Default (seed) rows can only be disabled and enabled;
 * disabled rows stay listed, muted. Each action shows only when the Role
 * allows it.
 */
export function LookupListScreen({
  config,
  actions,
}: {
  config: LookupScreenConfig;
  actions: RecordActions;
}) {
  return (
    <Suspense
      fallback={
        <MasterListPageSkeleton
          back={config.back}
          title={config.plural}
          meta={config.description}
          actions={
            actions.create ? (
              <MasterAddButtonSkeleton label={`Add ${config.singular}`} />
            ) : undefined
          }
          details={config.withSkill === true}
        />
      }
    >
      <LookupListContent config={config} actions={actions} />
    </Suspense>
  );
}

function LookupListContent({
  config,
  actions,
}: {
  config: LookupScreenConfig;
  actions: RecordActions;
}) {
  const { data } = useSuspenseQuery(lookupListQuery(config.list));
  const command = useLookupCommand(config.list);
  const [query, setQuery] = useState("");
  /** Null closed, "new" adds, an item renames. */
  const [editing, setEditing] = useState<LookupItem | "new" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LookupItem | null>(null);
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
      Add {config.singular}
    </Button>
  ) : undefined;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          back={config.back ?? undefined}
          title={config.plural}
          meta={config.description}
          actions={addButton}
        />
        {data.items.length === 0 ? (
          <MasterEmpty
            icon={config.icon}
            tone={config.tone}
            title={`No ${config.plural} yet`}
            description={actions.create ? config.emptyDescription : undefined}
            action={addButton}
          />
        ) : (
          <div className="space-y-3">
            <MasterSearch
              label={`Search ${config.plural}`}
              value={query}
              onChange={setQuery}
            />
            <FormAlert message={listError} />
            {items.length === 0 ? (
              <EmptyState
                icon={MagnifyingGlassIcon}
                tone="neutral"
                title={`No ${config.singular} matches “${query.trim()}”.`}
                className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
              />
            ) : (
              <ul
                aria-label={config.plural}
                className="bg-card divide-y rounded-xl border"
              >
                {items.map((item) => (
                  <MasterRow
                    key={item.id}
                    name={item.name}
                    details={
                      config.withSkill === true && item.skill != null ? (
                        <p className="text-muted-foreground text-sm">
                          {SKILL_LABELS[item.skill]}
                        </p>
                      ) : undefined
                    }
                    isSeed={item.isSeed}
                    disabled={item.disabled}
                    busy={
                      command.isPending &&
                      "id" in command.variables &&
                      command.variables.id === item.id
                    }
                    editLabel={config.withSkill === true ? "Edit" : "Rename"}
                    onEdit={
                      !actions.update ||
                      (item.isSeed && config.withSkill !== true)
                        ? undefined
                        : () => {
                            setEditing(item);
                          }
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
        <LookupNameDialog
          config={config}
          item={editing === "new" ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
      <ConfirmDeleteDialog
        name={pendingDelete?.name ?? null}
        description={config.deleteDescription}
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

/** See ADR CM-0035. */
export function LabourCategoriesList({ actions }: { actions: RecordActions }) {
  return (
    <LookupListScreen config={LABOUR_CATEGORIES_SCREEN} actions={actions} />
  );
}
