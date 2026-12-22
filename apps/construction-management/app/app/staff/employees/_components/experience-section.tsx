import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { FieldError } from "@/components/auth/field-error";
import { FormSection } from "@/components/forms/form-section";
import {
  MAX_EXPERIENCE,
  experienceMonths,
  type PreviousExperienceInput,
} from "@/src/labour/domain/experience";
import { isCalendarDate } from "@/src/shared-kernel/calendar-date";

import type { EmployeeFormValues } from "./employee-form-schema";
import { experienceLabel } from "./experience-label";

type Form = UseFormReturn<EmployeeFormValues>;

/** Rows with both dates typed and in order: what a total can count. */
function dated(
  rows: readonly PreviousExperienceInput[],
): PreviousExperienceInput[] {
  return rows.filter(
    ({ startDate, endDate }) =>
      isCalendarDate(startDate) &&
      isCalendarDate(endDate) &&
      startDate <= endDate,
  );
}

function ExperienceRow({
  form,
  index,
  onRemove,
}: {
  form: Form;
  index: number;
  /** Left out when the viewer can only read. */
  onRemove?: () => void;
}) {
  const row = useWatch({
    control: form.control,
    name: `previousExperience.${index}`,
  });
  const errors = form.formState.errors.previousExperience?.[index];
  const name = `Experience ${String(index + 1)}`;
  const id = `employee-experience-${String(index)}`;
  const worked = dated([row]);
  return (
    <li aria-label={name} className="space-y-3 rounded-lg border p-4">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className="text-sm font-medium">
          {name}
          {worked.length > 0 && (
            <span className="text-muted-foreground font-normal">
              {" · "}
              {experienceLabel(experienceMonths(worked))}
            </span>
          )}
        </p>
        {onRemove != null && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${name}`}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-company`} required>
            Company name
          </Label>
          <Input
            id={`${id}-company`}
            className="h-10"
            autoComplete="off"
            placeholder="Sri Balaji Constructions"
            aria-required
            aria-invalid={errors?.companyName != null}
            {...form.register(`previousExperience.${index}.companyName`)}
          />
          <FieldError message={errors?.companyName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-start`} required>
            Start date
          </Label>
          <Input
            id={`${id}-start`}
            type="date"
            className="h-10"
            aria-required
            aria-invalid={errors?.startDate != null}
            {...form.register(`previousExperience.${index}.startDate`)}
          />
          <FieldError message={errors?.startDate?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-end`} required>
            End date
          </Label>
          <Input
            id={`${id}-end`}
            type="date"
            className="h-10"
            aria-required
            aria-invalid={errors?.endDate != null}
            {...form.register(`previousExperience.${index}.endDate`)}
          />
          <FieldError message={errors?.endDate?.message} />
        </div>
      </div>
    </li>
  );
}

/** Years typed when the companies are not known (ADR CM-0068 §3). */
function TypedYears({ form }: { form: Form }) {
  const error = form.formState.errors.experienceYears?.message;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="employee-experience-years">Experience (years)</Label>
        <Input
          id="employee-experience-years"
          className="h-10"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          aria-invalid={error != null}
          aria-describedby="employee-experience-years-hint"
          {...form.register("experienceYears")}
        />
        <p
          id="employee-experience-years-hint"
          className="text-muted-foreground text-xs"
        >
          Whole years, when you do not know the companies.
        </p>
        <FieldError message={error} />
      </div>
    </div>
  );
}

/**
 * The Experience card (ADR CM-0068): the companies they worked for before
 * joining, and the total their dates add up to.
 */
export function ExperienceSection({
  form,
  readOnly,
}: {
  form: Form;
  readOnly: boolean;
}) {
  const companies = useFieldArray({
    control: form.control,
    name: "previousExperience",
  });
  const rows = useWatch({ control: form.control, name: "previousExperience" });
  const counted = dated(rows);
  return (
    <FormSection
      title="Experience"
      hint="Where they worked before joining. The total is worked out from the dates."
    >
      {companies.fields.length === 0 ? (
        <TypedYears form={form} />
      ) : (
        <ul className="space-y-3">
          {companies.fields.map((field, index) => (
            <ExperienceRow
              key={field.id}
              form={form}
              index={index}
              onRemove={
                readOnly
                  ? undefined
                  : () => {
                      companies.remove(index);
                    }
              }
            />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!readOnly && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={companies.fields.length >= MAX_EXPERIENCE}
            onClick={() => {
              companies.append({ companyName: "", startDate: "", endDate: "" });
            }}
          >
            <Plus aria-hidden="true" />
            Add Experience
          </Button>
        )}
        {counted.length > 0 && (
          <p className="text-sm">
            Total experience:{" "}
            <span className="font-semibold">
              {experienceLabel(experienceMonths(counted))}
            </span>
          </p>
        )}
      </div>
    </FormSection>
  );
}
