"use client";

import { RankingIcon } from "@phosphor-icons/react/ssr";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Suspense, useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import {
  ConfirmDeleteDialog,
  MasterEmpty,
  MasterRow,
} from "@/app/app/_components/masters/master-list-parts";
import {
  MasterAddButtonSkeleton,
  MasterListPageSkeleton,
} from "@/app/app/_components/masters/masters-skeletons";
import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import { employeeCount } from "@/lib/staff-nav";
import {
  gradesQuery,
  useGradeCommand,
  type GradeItem,
} from "@/src/queries/grades";

import { GradeDialog } from "./grade-dialog";

/** What the viewer's Employees menu allows (ADR CM-0056 §5). */
export type GradeActions = {
  create: boolean;
  update: boolean;
  delete: boolean;
};

const TITLE = "Grades";
const META =
  "Optional on an Employee. A Grade does not change their wage or access.";

/** The Company's Grades: add, edit and delete, as the Role allows. */
export function GradesList({ actions }: { actions: GradeActions }) {
  return (
    <Suspense
      fallback={
        <MasterListPageSkeleton
          title={TITLE}
          meta={META}
          actions={
            actions.create ? (
              <MasterAddButtonSkeleton label="Add Grade" />
            ) : undefined
          }
        />
      }
    >
      <GradesListContent actions={actions} />
    </Suspense>
  );
}

function Levels({ grade }: { grade: GradeItem }) {
  return (
    <div className="space-y-1.5">
      <p className="text-muted-foreground text-sm">
        {employeeCount(grade.employeeCount)}
      </p>
      {grade.levels.length === 0 ? null : (
        <ul
          aria-label={`Levels of ${grade.name}`}
          className="flex flex-wrap gap-1.5"
        >
          {grade.levels.map((level) => (
            <li key={level.id}>
              <Badge variant="outline" className="font-normal">
                <span className="font-medium">{level.name}</span>
                {level.experience}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GradesListContent({ actions }: { actions: GradeActions }) {
  const { data } = useSuspenseQuery(gradesQuery);
  const command = useGradeCommand();
  /** Null closed, "new" adds, an item edits. */
  const [editing, setEditing] = useState<GradeItem | "new" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<GradeItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [standardError, setStandardError] = useState<string | undefined>();

  const addButton = actions.create ? (
    <Button
      type="button"
      onClick={() => {
        setEditing("new");
      }}
    >
      <Plus aria-hidden="true" />
      Add Grade
    </Button>
  ) : undefined;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          title={TITLE}
          meta={META}
          actions={data.items.length === 0 ? undefined : addButton}
        />
        {data.items.length === 0 ? (
          <div className="space-y-3">
            <MasterEmpty
              icon={RankingIcon}
              tone="sky"
              title="No Grades yet"
              description="Start with the standard set, G1 (senior management) to G8 (helper) with Levels L1 to L4, and change it to suit you. Or add your own."
              action={
                actions.create ? (
                  <>
                    <Button
                      type="button"
                      disabled={command.isPending}
                      onClick={() => {
                        setStandardError(undefined);
                        command.mutate(
                          { kind: "standard" },
                          {
                            onError: (error) => {
                              setStandardError(fieldForCode(error, {}).message);
                            },
                          },
                        );
                      }}
                    >
                      {command.isPending ? "Adding…" : "Add standard grades"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditing("new");
                      }}
                    >
                      Add your own
                    </Button>
                  </>
                ) : undefined
              }
            />
            <FormAlert message={standardError} />
          </div>
        ) : (
          <ul
            aria-label="Grades"
            className="bg-card divide-y rounded-xl border"
          >
            {data.items.map((item) => (
              <MasterRow
                key={item.id}
                name={
                  item.description == null
                    ? item.name
                    : `${item.name} · ${item.description}`
                }
                details={<Levels grade={item} />}
                disabled={false}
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
                onDelete={
                  actions.delete
                    ? () => {
                        setDeleteError(undefined);
                        setPendingDelete(item);
                      }
                    : undefined
                }
              />
            ))}
          </ul>
        )}
      </div>
      {editing != null ? (
        <GradeDialog
          item={editing === "new" ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
      <ConfirmDeleteDialog
        name={pendingDelete?.name ?? null}
        description="The Grade and its Levels leave your list. Give any Employees on it another Grade, or none, first."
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
                setDeleteError(fieldForCode(error, {}).message);
              },
            },
          );
        }}
      />
    </div>
  );
}
