"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Suspense, useDeferredValue, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import {
  MAX_TEAM_SELECTION,
  projectEmployeeOptionsQuery,
  useAddProjectEmployees,
  type ProjectEmployeeOption,
} from "@/src/queries/project-resources";

import { ResourcePickerSkeleton } from "./resources-skeletons";
import { employeeDetail } from "./employee-lines";
import { SelectAllRow } from "./select-all-row";
import type { RoleTab } from "./team-tabs";

const schema = z.object({
  from: z.string().min(1, "Enter the date they start on this Project"),
  remark: z.string().trim().max(500, "Use at most 500 characters"),
});

type Values = z.infer<typeof schema>;

const SERVER_FIELDS: Record<string, keyof Values> = {
  FROM_DATE_INVALID: "from",
  FROM_BEFORE_JOINING_DATE: "from",
  TRANSFER_BEFORE_LAST_TRANSFER: "from",
  REMARK_TOO_LONG: "remark",
};

function Choices({
  projectId,
  tab,
  search,
  chosen,
  disabled,
  onToggle,
}: {
  projectId: string;
  tab: RoleTab;
  search: string;
  chosen: ReadonlyMap<string, ProjectEmployeeOption>;
  /** While an Add is saving: a tick then would be lost. */
  disabled: boolean;
  onToggle: (items: readonly ProjectEmployeeOption[], checked: boolean) => void;
}) {
  const id = useId();
  const { data } = useSuspenseQuery(
    projectEmployeeOptionsQuery(projectId, tab.key, search),
  );
  return (
    <>
      <div className="bg-card -mx-1 divide-y overflow-hidden rounded-lg border">
        <SelectAllRow
          listed={data.items}
          chosen={chosen}
          isPartial={search.trim() !== "" || data.hasMore}
          disabled={disabled}
          onToggle={(checked) => {
            onToggle(data.items, checked);
          }}
        />
        <ul
          aria-label={`${tab.title} not on this Project`}
          className="max-h-64 divide-y overflow-y-auto"
        >
          {data.items.map((item) => {
            const itemId = `${id}-${item.id}`;
            const detail = employeeDetail(item);
            return (
              <li key={item.id}>
                <label
                  htmlFor={itemId}
                  className="hover:bg-muted/50 flex cursor-pointer items-center gap-3 px-3 py-2.5"
                >
                  <Checkbox
                    id={itemId}
                    checked={chosen.has(item.id)}
                    disabled={disabled}
                    onCheckedChange={(checked) => {
                      onToggle([item], checked);
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {item.name}
                    </span>
                    {detail !== "" && (
                      <span className="text-muted-foreground block truncate text-xs">
                        {detail}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            );
          })}
          {data.items.length === 0 && (
            <li className="text-muted-foreground px-3 py-6 text-center text-sm">
              {search.trim() === ""
                ? tab.nothingToAdd
                : `No ${tab.title} match “${search.trim()}”.`}
            </li>
          )}
        </ul>
      </div>
      {data.hasMore && (
        <p className="text-muted-foreground text-xs">
          Showing the first {data.items.length}. Search by name, Employee Id or
          mobile to find others.
        </p>
      )}
    </>
  );
}

/**
 * Add Employees to a Project from one Role tab, or from All (ADR CM-0038
 * §2, CM-0055 §5, CM-0067): tick active Employees of the tab not on it (search by
 * name, Employee Id or mobile; ticks survive a new search, and Select all
 * changes only the Employees listed),
 * choose the From date (the Company's today unless changed) and an
 * optional remark, and save them together. All or none: a refusal names
 * the Employee, and a date problem shows on the From field.
 */
export function AddEmployeesDialog({
  projectId,
  tab,
  today,
  open,
  onOpenChange,
}: {
  projectId: string;
  tab: RoleTab;
  /** The Company's today, `YYYY-MM-DD`. */
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const add = useAddProjectEmployees(projectId);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [chosen, setChosen] = useState<
    ReadonlyMap<string, ProjectEmployeeOption>
  >(() => new Map());
  const [pickError, setPickError] = useState<string | undefined>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { from: today, remark: "" },
  });
  const errors = form.formState.errors;
  const tooMany = chosen.size - MAX_TEAM_SELECTION;

  const close = () => {
    form.reset({ from: today, remark: "" });
    setSearch("");
    setChosen(new Map());
    setPickError(undefined);
    add.reset();
    onOpenChange(false);
  };

  const submit = form.handleSubmit(async (values) => {
    if (chosen.size === 0) {
      setPickError("Tick at least one Employee.");
      return;
    }
    if (tooMany > 0) return;
    try {
      await add.mutateAsync({
        employeeIds: [...chosen.keys()],
        from: values.from,
        remark: values.remark === "" ? null : values.remark,
      });
      close();
    } catch (error) {
      const { field, message } = fieldForCode(error, SERVER_FIELDS);
      form.setError(field ?? "root", { message });
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
    >
      <DialogContent className="grid-cols-1 sm:max-w-lg">
        <form
          noValidate
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <DialogHeader>
            <DialogTitle>Add {tab.title}</DialogTitle>
            <DialogDescription>{tab.addDescription}</DialogDescription>
          </DialogHeader>
          <fieldset className="min-w-0 space-y-2">
            <legend className="sr-only">{tab.title}</legend>
            <InputGroup>
              <InputGroupAddon>
                <Search aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label={`Search ${tab.title}`}
                placeholder="Search name, Employee Id or mobile"
                value={search}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
              />
            </InputGroup>
            {open && (
              <Suspense fallback={<ResourcePickerSkeleton label={tab.title} />}>
                <Choices
                  projectId={projectId}
                  tab={tab}
                  search={deferredSearch}
                  chosen={chosen}
                  disabled={add.isPending}
                  onToggle={(items, checked) => {
                    setPickError(undefined);
                    setChosen((was) => {
                      const next = new Map(was);
                      for (const item of items) {
                        if (checked) next.set(item.id, item);
                        else next.delete(item.id);
                      }
                      return next;
                    });
                  }}
                />
              </Suspense>
            )}
            <p className="text-muted-foreground text-sm" aria-live="polite">
              {chosen.size} selected
            </p>
            <FieldError
              message={
                tooMany > 0
                  ? `Add at most ${String(MAX_TEAM_SELECTION)} Employees at a time. Untick ${String(tooMany)} to continue.`
                  : pickError
              }
            />
          </fieldset>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${id}-from`} required>
                From
              </Label>
              <Input
                id={`${id}-from`}
                type="date"
                className="h-10"
                aria-required
                aria-invalid={errors.from != null}
                aria-describedby={`${id}-from-hint`}
                {...form.register("from")}
              />
              <p
                id={`${id}-from-hint`}
                className="text-muted-foreground text-xs"
              >
                Their first day on this Project.
              </p>
              <FieldError message={errors.from?.message} />
            </div>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${id}-remark`}>Remark (optional)</Label>
            <Textarea
              id={`${id}-remark`}
              rows={2}
              maxLength={500}
              aria-invalid={errors.remark != null}
              {...form.register("remark")}
            />
            <FieldError message={errors.remark?.message} />
          </div>
          <FormAlert message={errors.root?.message} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={add.isPending}>
              {add.isPending
                ? "Adding…"
                : chosen.size > 1
                  ? `Add ${String(chosen.size)} Employees`
                  : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
