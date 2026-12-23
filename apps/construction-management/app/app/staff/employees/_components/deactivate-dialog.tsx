"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import {
  useEmployeeCommand,
  type EmployeeResponse,
} from "@/src/queries/employees";
import { leavingDateProblem } from "@/src/labour/domain/experience";
import { todayIn } from "@/src/shared-kernel/calendar-date";

function DeactivateForm({
  employee,
  timeZone,
  onDone,
}: {
  employee: EmployeeResponse;
  timeZone: string;
  onDone: () => void;
}) {
  const command = useEmployeeCommand();
  const { joiningDate } = employee;
  const today = todayIn(timeZone);
  const form = useForm<{ leavingDate: string }>({
    resolver: zodResolver(
      z.object({
        leavingDate: z.string().superRefine((value, ctx) => {
          const message = leavingDateProblem(value, { joiningDate, today });
          if (message != null) ctx.addIssue({ code: "custom", message });
        }),
      }),
    ),
    defaultValues: { leavingDate: today < joiningDate ? joiningDate : today },
  });
  const { errors } = form.formState;
  const error = errors.leavingDate?.message;
  const submit = form.handleSubmit(async ({ leavingDate }) => {
    try {
      await command.mutateAsync({
        kind: "deactivate",
        id: employee.id,
        leavingDate,
      });
      onDone();
    } catch (caught) {
      const { field, message } = fieldForCode(caught, {
        LEAVING_DATE_INVALID: "leavingDate",
        LEAVING_DATE_BEFORE_ATTENDANCE: "leavingDate",
      } as const);
      form.setError(field ?? "root", { message });
    }
  });
  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="deactivate-leaving-date" required>
          Leaving date
        </Label>
        <Input
          id="deactivate-leaving-date"
          type="date"
          className="h-10"
          aria-required
          aria-invalid={error != null}
          aria-describedby={
            error == null
              ? "deactivate-leaving-date-hint"
              : "deactivate-leaving-date-hint deactivate-leaving-date-error"
          }
          {...form.register("leavingDate")}
        />
        <p
          id="deactivate-leaving-date-hint"
          className="text-muted-foreground text-xs"
        >
          Their last day with you.
        </p>
        <FieldError id="deactivate-leaving-date-error" message={error} />
      </div>
      <FormAlert message={errors.root?.message} />
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <Button type="submit" disabled={command.isPending}>
          Deactivate
        </Button>
      </AlertDialogFooter>
    </form>
  );
}

/** Marks an Employee Inactive from their leaving date (ADR CM-0075). */
export function DeactivateDialog({
  employee,
  timeZone,
  open,
  onOpenChange,
}: {
  /** Kept after the dialog closes so its text stays while it animates out. */
  employee: EmployeeResponse | null;
  /** The Company's: "today" is the same day as the API's. */
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate {employee?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            They leave the attendance screen, and their experience here stops on
            the leaving date. Their attendance, payments and balance stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {employee != null && (
          <DeactivateForm
            key={employee.id}
            employee={employee}
            timeZone={timeZone}
            onDone={() => {
              onOpenChange(false);
            }}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
