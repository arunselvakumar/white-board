import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { FieldError } from "@/components/auth/field-error";
import { FormSection } from "@/components/forms/form-section";
import {
  MAX_EXPERIENCE,
  addExperience,
  experienceBeforeJoiningMonths,
  experienceHereMonths,
  experienceMonths,
  type PreviousExperienceInput,
} from "@/src/labour/domain/experience";
import { isCalendarDate, todayIn } from "@/src/shared-kernel/calendar-date";

import type { EmployeeFormValues } from "./employee-form-schema";
import { experienceLabel, totalExperienceLabel } from "./experience-label";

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

function DateField({
  form,
  name,
  label,
  hint,
  required = false,
}: {
  form: Form;
  name: "joiningDate" | "leavingDate";
  label: string;
  hint?: string;
  required?: boolean;
}) {
  const id = `employee-${name === "joiningDate" ? "joining" : "leaving"}-date`;
  const error = form.formState.errors[name]?.message;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      <Input
        id={id}
        type="date"
        className="h-10"
        autoComplete="off"
        aria-required={required || undefined}
        aria-invalid={error != null}
        aria-describedby={
          [
            hint == null ? null : `${id}-hint`,
            error == null ? null : `${id}-error`,
          ]
            .filter((part) => part != null)
            .join(" ") || undefined
        }
        {...form.register(name)}
      />
      {hint != null && (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

/** Years typed when the companies are not known (ADR CM-0068 §3). */
function TypedYears({ form }: { form: Form }) {
  const error = form.formState.errors.experienceYears?.message;
  return (
    <div className="space-y-1.5">
      <Label htmlFor="employee-experience-years">
        Experience before joining (years)
      </Label>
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
  );
}

/** The total as the dates and years typed so far make it (ADR CM-0075). */
function TotalLine({
  form,
  isInactive,
  timeZone,
}: {
  form: Form;
  isInactive: boolean;
  timeZone: string;
}) {
  const [joiningDate, leavingDate, experienceYears, previousExperience] =
    useWatch({
      control: form.control,
      name: [
        "joiningDate",
        "leavingDate",
        "experienceYears",
        "previousExperience",
      ],
    });
  const listed = previousExperience.length > 0;
  const counted = dated(previousExperience);
  const years = experienceYears.trim();
  const before = experienceBeforeJoiningMonths({
    previousExperience: counted,
    experienceYears: !listed && /^\d{1,2}$/.test(years) ? Number(years) : null,
  });
  const here = isCalendarDate(joiningDate)
    ? experienceHereMonths(
        {
          joiningDate,
          isActive: !isInactive,
          leavingDate:
            isInactive && isCalendarDate(leavingDate) ? leavingDate : null,
        },
        todayIn(timeZone),
      )
    : null;
  const label = totalExperienceLabel(addExperience(before, here));
  if (label == null) return null;
  return (
    <p className="text-sm">
      Total experience: <span className="font-semibold">{label}</span>
    </p>
  );
}

/**
 * The Experience card (ADR CM-0068, CM-0075): when they joined, where they
 * worked before, and the total, which counts their time here too.
 */
export function ExperienceSection({
  form,
  isInactive,
  timeZone,
  readOnly,
}: {
  form: Form;
  /** Their leaving date can be corrected. */
  isInactive: boolean;
  /** The Company's, so the total is the one the API gives. */
  timeZone: string;
  readOnly: boolean;
}) {
  const companies = useFieldArray({
    control: form.control,
    name: "previousExperience",
  });
  return (
    <FormSection
      title="Experience"
      hint="When they joined, and where they worked before. The total counts their time here and grows on its own."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <DateField
          form={form}
          name="joiningDate"
          label="Joining date"
          required
        />
        {isInactive && (
          <DateField
            form={form}
            name="leavingDate"
            label="Leaving date"
            hint="Their last day with you. When it is blank, their time here is not counted."
          />
        )}
        {companies.fields.length === 0 && <TypedYears form={form} />}
      </div>
      {companies.fields.length > 0 && (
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
        <TotalLine form={form} isInactive={isInactive} timeZone={timeZone} />
      </div>
    </FormSection>
  );
}
