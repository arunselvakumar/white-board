"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label, RequiredIndicator } from "@repo/ui/components/label";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import { useGradeCommand, type GradeItem } from "@/src/queries/grades";
import { QueryHttpError } from "@/src/queries/http";

const MAX_LEVELS = 20;

function upto(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Use at most ${String(max)} characters`);
}

const schema = z
  .object({
    name: upto(20).min(1, "Enter the Grade name"),
    description: upto(100),
    levels: z.array(
      z.object({
        /** Null for a Level not saved yet. */
        levelId: z.string().nullable(),
        name: upto(20).min(1, "Enter the Level name"),
        experience: upto(60),
      }),
    ),
  })
  .superRefine(({ levels }, ctx) => {
    const seen = new Set<string>();
    levels.forEach((level, index) => {
      const key = level.name.toLowerCase();
      if (key !== "" && seen.has(key))
        ctx.addIssue({
          code: "custom",
          path: ["levels", index, "name"],
          message: "This Grade already has a Level with this name",
        });
      seen.add(key);
    });
  });

type Values = z.infer<typeof schema>;

const SERVER_FIELDS: Record<string, FieldPath<Values>> = {
  GRADE_NAME_REQUIRED: "name",
  GRADE_NAME_TOO_LONG: "name",
  GRADE_NAME_TAKEN: "name",
  GRADE_DESCRIPTION_TOO_LONG: "description",
};

/** The Level a server error is about, by its place in the form. */
function levelOf(error: unknown): number | null {
  if (!(error instanceof QueryHttpError)) return null;
  const { details } = error;
  return typeof details === "object" &&
    details != null &&
    "level" in details &&
    typeof details.level === "number"
    ? details.level
    : null;
}

/** "L3" after two Levels, unless that name is in use. */
function nextLevelName(levels: readonly { name: string }[]): string {
  const taken = new Set(levels.map((level) => level.name.toUpperCase()));
  const name = `L${String(levels.length + 1)}`;
  return taken.has(name) ? "" : name;
}

/** Add or edit a Grade with its Levels, saved together (ADR CM-0056 §1). */
export function GradeDialog({
  item,
  onClose,
}: {
  /** Null to add. */
  item: GradeItem | null;
  onClose: () => void;
}) {
  const command = useGradeCommand();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: item?.name ?? "",
      description: item?.description ?? "",
      levels: (item?.levels ?? []).map((level) => ({
        levelId: level.id,
        name: level.name,
        experience: level.experience ?? "",
      })),
    },
  });
  const levels = useFieldArray({ control: form.control, name: "levels" });
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    const grade = {
      name: values.name,
      description: values.description === "" ? null : values.description,
      levels: values.levels.map((level) => ({
        id: level.levelId,
        name: level.name,
        experience: level.experience === "" ? null : level.experience,
      })),
    };
    try {
      await command.mutateAsync(
        item == null
          ? { kind: "create", grade }
          : {
              kind: "update",
              id: item.id,
              grade,
              expectedUpdatedAt: item.updatedAt,
            },
      );
      onClose();
    } catch (error) {
      const { field, message } = fieldForCode(error, SERVER_FIELDS);
      const level = levelOf(error);
      form.setError(
        level == null ? (field ?? "root") : `levels.${level}.name`,
        { message },
      );
    }
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <form
          noValidate
          className="space-y-5"
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {item == null ? "Add Grade" : `Edit ${item.name}`}
            </DialogTitle>
            <DialogDescription>
              A grade of your Company, like G7 for skilled workers, and the
              Levels in it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <div className="space-y-1.5">
              <Label htmlFor="grade-name" required>
                Grade
              </Label>
              <Input
                id="grade-name"
                className="h-10"
                autoComplete="off"
                aria-required
                placeholder="G7"
                aria-invalid={errors.name != null}
                {...form.register("name")}
              />
              <FieldError message={errors.name?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grade-description">Description</Label>
              <Input
                id="grade-description"
                className="h-10"
                autoComplete="off"
                placeholder="Skilled worker"
                aria-invalid={errors.description != null}
                {...form.register("description")}
              />
              <FieldError message={errors.description?.message} />
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Levels</legend>
            {levels.fields.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No Levels. Employees can be on the Grade alone.
              </p>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className="text-muted-foreground grid grid-cols-[6rem_minmax(0,1fr)_2.25rem] gap-2 text-xs font-medium"
                >
                  <span>
                    Level
                    <RequiredIndicator />
                  </span>
                  <span>Usual experience</span>
                </div>
                <ul className="-mx-1 -mt-1 max-h-[40vh] space-y-2 overflow-y-auto p-1">
                  {levels.fields.map((field, index) => {
                    const error = errors.levels?.[index];
                    const label = `Level ${String(index + 1)}`;
                    return (
                      <li key={field.id} className="space-y-1">
                        <div className="grid grid-cols-[6rem_minmax(0,1fr)_2.25rem] items-center gap-2">
                          <Input
                            aria-label={`${label} name`}
                            aria-required
                            autoComplete="off"
                            placeholder="L1"
                            aria-invalid={error?.name != null}
                            {...form.register(`levels.${index}.name`)}
                          />
                          <Input
                            aria-label={`${label} usual experience`}
                            autoComplete="off"
                            placeholder="1 to 2 years"
                            aria-invalid={error?.experience != null}
                            {...form.register(`levels.${index}.experience`)}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${label}`}
                            onClick={() => {
                              levels.remove(index);
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                        <FieldError
                          message={
                            error?.name?.message ?? error?.experience?.message
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={levels.fields.length >= MAX_LEVELS}
              onClick={() => {
                levels.append({
                  levelId: null,
                  name: nextLevelName(form.getValues("levels")),
                  experience: "",
                });
              }}
            >
              <Plus aria-hidden="true" />
              Add Level
            </Button>
          </fieldset>
          <FormAlert message={errors.root?.message} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={command.isPending}>
              {command.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
