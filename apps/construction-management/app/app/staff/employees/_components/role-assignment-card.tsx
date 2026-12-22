import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Button } from "@repo/ui/components/button";

import { ChoiceSelect } from "@/app/app/staff/_components/role-assignment";
import { FormSection } from "@/components/forms/form-section";
import type { EmployeeResponse } from "@/src/queries/employees";

import {
  MAX_ADDITIONAL_ROLES,
  type EmployeeFormValues,
} from "./employee-form-schema";
import {
  pickableRoles,
  rolesUnder,
  type Choice,
  type RoleOption,
} from "./role-choices";

type Form = UseFormReturn<EmployeeFormValues>;

/** Where one Role of the form is kept: the main one, or one besides it. */
type RolePath =
  | { departmentId: "departmentId"; roleId: "roleId" }
  | {
      departmentId: `additionalRoles.${number}.departmentId`;
      roleId: `additionalRoles.${number}.roleId`;
    };

/**
 * One Department and a Role under it, both required. Picking another
 * Department clears the Role.
 */
function RoleFields({
  form,
  path,
  idPrefix,
  departments,
  roles,
  errors,
}: {
  form: Form;
  path: RolePath;
  idPrefix: string;
  departments: readonly Choice[];
  roles: readonly RoleOption[];
  errors: { departmentId?: string; roleId?: string };
}) {
  const [departmentId, roleId] = useWatch({
    control: form.control,
    name: [path.departmentId, path.roleId],
  });
  const under = rolesUnder(pickableRoles(roles), departmentId);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ChoiceSelect
        id={`${idPrefix}-department`}
        label="Department"
        value={departmentId}
        choices={departments}
        placeholder="Choose a Department"
        onChange={(next) => {
          if (next === departmentId) return;
          form.setValue(path.departmentId, next, {
            shouldDirty: true,
            shouldValidate: form.formState.isSubmitted,
          });
          form.setValue(path.roleId, "", { shouldDirty: true });
        }}
        error={errors.departmentId}
      />
      <ChoiceSelect
        id={`${idPrefix}-role`}
        label="Role"
        value={roleId}
        choices={under.map((role) => ({ value: role.id, label: role.name }))}
        placeholder={
          departmentId === ""
            ? "Choose a Department first"
            : under.length === 0
              ? "No Roles under this Department"
              : "Choose a Role"
        }
        disabled={departmentId === "" || under.length === 0}
        onChange={(next) => {
          form.setValue(path.roleId, next, {
            shouldDirty: true,
            shouldValidate: true,
          });
        }}
        error={errors.roleId}
      />
    </div>
  );
}

/** The Owner's Role, which cannot change (ADR CM-0062 §4). */
function OwnerRole({ owner }: { owner: EmployeeResponse }) {
  const department = owner.department?.name ?? "No department";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ChoiceSelect
        id="employee-department"
        label="Department"
        value={department}
        choices={[{ value: department, label: department }]}
        placeholder=""
        disabled
        onChange={() => undefined}
      />
      <ChoiceSelect
        id="employee-role"
        label="Role"
        value={owner.role.id}
        choices={[{ value: owner.role.id, label: owner.role.name }]}
        placeholder=""
        disabled
        onChange={() => undefined}
      />
    </div>
  );
}

/**
 * Role assignment on Add and Edit Employee (ADR CM-0055 §2, CM-0070): their
 * Department and Role, from the Company's live ones (never the Owner Role,
 * ADR CM-0062 §3), and with "Add another role" as many more as they hold.
 * The first is their main Role. `children` follow: Grade and Level (ADR
 * CM-0056), which they have once whatever their Roles. The Owner's Employee
 * shows its Role, fixed.
 */
export function RoleAssignmentCard({
  form,
  roles,
  departments,
  employee,
  readOnly,
  children,
}: {
  form: Form;
  roles: readonly RoleOption[];
  departments: readonly Choice[];
  employee: EmployeeResponse | null;
  readOnly: boolean;
  children: ReactNode;
}) {
  const others = useFieldArray({
    control: form.control,
    name: "additionalRoles",
  });
  const errors = form.formState.errors;
  const several = others.fields.length > 0;
  if (employee?.isOwner === true)
    return (
      <FormSection
        title="Role assignment"
        hint="The Owner's Role. The Owner can do everything; only Transfer ownership moves it."
      >
        <OwnerRole owner={employee} />
        <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      </FormSection>
    );
  return (
    <FormSection
      title="Role assignment"
      hint={
        several
          ? "When they sign in, they can do everything any of these Roles allows, on all their Projects."
          : "Their Department and Role. When they sign in, the Role decides what they may do."
      }
    >
      <ul className="space-y-3">
        <li
          aria-label={several ? "Main role" : "Role"}
          className={several ? "space-y-3 rounded-lg border p-4" : undefined}
        >
          {several && (
            <p className="flex min-h-8 flex-wrap items-center gap-x-1.5 text-sm font-medium">
              Main role
              <span className="text-muted-foreground font-normal">
                · shown on attendance and reports
              </span>
            </p>
          )}
          <RoleFields
            form={form}
            path={{ departmentId: "departmentId", roleId: "roleId" }}
            idPrefix="employee"
            departments={departments}
            roles={roles}
            errors={{
              departmentId: errors.departmentId?.message,
              roleId: errors.roleId?.message,
            }}
          />
        </li>
        {others.fields.map((field, index) => {
          const name = `Role ${String(index + 2)}`;
          const rowErrors = errors.additionalRoles?.[index];
          return (
            <li
              key={field.id}
              aria-label={name}
              className="space-y-3 rounded-lg border p-4"
            >
              <div className="flex min-h-8 items-center justify-between gap-3">
                <p className="text-sm font-medium">{name}</p>
                {!readOnly && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${name}`}
                    onClick={() => {
                      others.remove(index);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
              <RoleFields
                form={form}
                path={{
                  departmentId: `additionalRoles.${index}.departmentId`,
                  roleId: `additionalRoles.${index}.roleId`,
                }}
                idPrefix={`employee-role-${String(index + 2)}`}
                departments={departments}
                roles={roles}
                errors={{
                  departmentId: rowErrors?.departmentId?.message,
                  roleId: rowErrors?.roleId?.message,
                }}
              />
            </li>
          );
        })}
      </ul>
      {!readOnly && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={others.fields.length >= MAX_ADDITIONAL_ROLES}
          onClick={() => {
            others.append({ departmentId: "", roleId: "" });
          }}
        >
          <Plus aria-hidden="true" />
          Add another role
        </Button>
      )}
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </FormSection>
  );
}
