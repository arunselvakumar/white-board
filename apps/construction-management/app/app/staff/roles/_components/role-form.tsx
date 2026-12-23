"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { RefreshCw, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type UseFormReturn,
} from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Textarea } from "@repo/ui/components/textarea";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { PermissionMatrix } from "@/app/app/staff/_components/permission-matrix";
import { RoleMenuPreview } from "@/app/app/staff/_components/role-menu-preview";
import {
  savedOffDepartments,
  shownOffDepartments,
} from "@/lib/permission-matrix";
import { fieldForCode } from "@/lib/server-errors";
import { ROLES_PATH, employeeCount } from "@/lib/staff-nav";
import { departmentsQuery } from "@/src/queries/departments";
import { QueryHttpError } from "@/src/queries/http";
import {
  roleQuery,
  useCreateRole,
  useUpdateRole,
  type Role,
  type RoleInput,
} from "@/src/queries/roles";
import type {
  AccessDepartment,
  PermissionGrants,
} from "@/src/shared-kernel/access";

import { RoleFormSkeleton } from "../[id]/_components/roles-skeletons";
import { showSavedRole } from "./open-departments";
import { RoleEmployeesSheet } from "./role-employees-sheet";

const NAME_MAX = 100;

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter the Role name")
    .max(NAME_MAX, "Use at most 100 characters"),
  description: z.string().trim().max(300, "Use at most 300 characters"),
  /** A Department id, or "" for none: the field is optional (ADR CM-0050). */
  departmentId: z.string(),
  permissions: z.custom<PermissionGrants>(),
  /** The switches as shown: a department with nothing ticked starts off. */
  offDepartments: z.custom<AccessDepartment[]>(),
  /** Those that started off for that reason alone, and are not saved so. */
  emptyDepartments: z.custom<AccessDepartment[]>(),
});

/** The "No department" row; the form holds "" for it. */
const NO_DEPARTMENT = "__none__";

type Values = z.infer<typeof schema>;

const SERVER_FIELDS: Record<string, keyof Values> = {
  ROLE_NAME_REQUIRED: "name",
  ROLE_NAME_TOO_LONG: "name",
  ROLE_NAME_TAKEN: "name",
  ROLE_DEFAULT_NAME_LOCKED: "name",
  ROLE_DESCRIPTION_TOO_LONG: "description",
  ROLE_DEPARTMENT_NOT_FOUND: "departmentId",
};

function valuesOf(role: Role | null): Values {
  const permissions = role?.permissions ?? {};
  const storedOff = role?.offDepartments ?? [];
  const offDepartments = shownOffDepartments(permissions, storedOff);
  return {
    name: role?.name ?? "",
    description: role?.description ?? "",
    departmentId: role?.department?.id ?? "",
    permissions,
    offDepartments,
    emptyDepartments: offDepartments.filter((key) => !storedOff.includes(key)),
  };
}

/** "Accountant" → "Accountant copy", cut to fit the name limit (ADR CM-0066). */
export function copyNameOf(name: string): string {
  const suffix = " copy";
  return `${name.slice(0, NAME_MAX - suffix.length).trimEnd()}${suffix}`;
}

/**
 * Add Role filled in from a Role being duplicated: its name with " copy",
 * its Department, description and matrix. The Owner Role has no matrix to
 * copy (ADR CM-0062 §3), so the form starts blank for it.
 */
function copyValuesOf(source: Role): Values {
  if (source.isOwner) return valuesOf(null);
  return { ...valuesOf(source), name: copyNameOf(source.name) };
}

function inputOf(values: Values): RoleInput {
  return {
    name: values.name,
    description: values.description === "" ? null : values.description,
    departmentId: values.departmentId === "" ? null : values.departmentId,
    permissions: values.permissions,
    offDepartments: savedOffDepartments(
      values.permissions,
      values.offDepartments,
      values.emptyDepartments,
    ),
  };
}

/**
 * The Department a Role is under: optional, so the list starts with "No
 * department" (ADR CM-0050). The Department the form starts on is
 * offered while the list loads, so Edit and Duplicate show it at once,
 * and stays offered with a Retry when the list fails to load.
 */
function DepartmentField({
  form,
  current,
  prefilled,
  readOnly,
}: {
  form: UseFormReturn<Values>;
  current: Role["department"];
  /** `current` came from the Department Add Role was clicked on. */
  prefilled: boolean;
  readOnly: boolean;
}) {
  const query = useQuery(departmentsQuery);
  const departments = query.data?.items ?? (current == null ? [] : [current]);
  const items = [
    { value: NO_DEPARTMENT, label: "No department" },
    ...departments.map((item) => ({ value: item.id, label: item.name })),
  ];
  const error = form.formState.errors.departmentId?.message;
  const chosen = useWatch({ control: form.control, name: "departmentId" });
  return (
    <div className="space-y-1.5">
      <Label htmlFor="role-department">Department</Label>
      <Controller
        name="departmentId"
        control={form.control}
        render={({ field }) => (
          <Select
            items={items}
            value={field.value === "" ? NO_DEPARTMENT : field.value}
            onValueChange={(next) => {
              if (typeof next === "string")
                field.onChange(next === NO_DEPARTMENT ? "" : next);
            }}
            disabled={readOnly || query.isPending}
          >
            <SelectTrigger
              id="role-department"
              className="w-full min-w-0"
              aria-invalid={error != null}
              aria-describedby="role-department-hint"
            >
              <SelectValue placeholder="No department" />
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              aria-label="Departments"
            >
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      <p id="role-department-hint" className="text-muted-foreground text-xs">
        {prefilled && chosen === current?.id
          ? `Filled in because you added this Role from ${current.name}. You can change it.`
          : "Optional. The Department this Role belongs to."}
      </p>
      {query.isError ? (
        <div
          role="alert"
          className="text-destructive flex flex-wrap items-center gap-x-2 text-sm"
        >
          Your departments did not load, so only some are listed.
          <Button
            type="button"
            variant="link"
            size="xs"
            className="h-auto px-0"
            disabled={query.isFetching}
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw aria-hidden />
            {query.isFetching ? "Retrying…" : "Retry"}
          </Button>
        </div>
      ) : null}
      <FieldError message={error} />
    </div>
  );
}

/** The matrix beside the menu it gives (ADR CM-0072); under it when narrow. */
function RolePermissions({
  form,
  readOnly,
}: {
  form: UseFormReturn<Values>;
  readOnly: boolean;
}) {
  const [permissions, offDepartments] = useWatch({
    control: form.control,
    name: ["permissions", "offDepartments"],
  });
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <PermissionMatrix
        value={permissions}
        offDepartments={offDepartments}
        onChange={(next) => {
          form.setValue("permissions", next, { shouldDirty: true });
        }}
        onOffDepartmentsChange={(next) => {
          form.setValue("offDepartments", next, { shouldDirty: true });
        }}
        readOnly={readOnly}
      />
      <RoleMenuPreview value={permissions} offDepartments={offDepartments} />
    </div>
  );
}

/** Name, Department, description and the Permission Matrix; Save adds or updates. */
function RoleForm({
  role,
  department,
  departmentPrefilled = false,
  readOnly,
  onSave,
  saving,
  banner,
  form,
}: {
  role: Role | null;
  /** The Department the form starts on, offered before the list loads. */
  department: Role["department"];
  departmentPrefilled?: boolean;
  readOnly: boolean;
  onSave: (input: RoleInput) => Promise<void>;
  saving: boolean;
  /** Above the actions: the stale-version notice on Edit. */
  banner?: ReactNode;
  form: UseFormReturn<Values>;
}) {
  const router = useRouter();
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSave(inputOf(values));
      router.push(ROLES_PATH);
    } catch (error) {
      if (error instanceof QueryHttpError && error.code === "STALE_ROLE")
        return;
      const { field, message } = fieldForCode(error, SERVER_FIELDS);
      form.setError(field ?? "root", { message });
    }
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <div className="bg-card rounded-xl border p-4 sm:p-5">
        <div className="grid max-w-2xl gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="role-name" required>
              Role name
            </Label>
            <Input
              id="role-name"
              className="h-10"
              autoComplete="off"
              placeholder="Site Engineer"
              readOnly={readOnly || role?.isSeed === true}
              aria-required
              aria-invalid={errors.name != null}
              aria-describedby={
                role?.isSeed === true ? "role-name-locked" : undefined
              }
              {...form.register("name")}
            />
            {role?.isSeed === true && !readOnly ? (
              <p
                id="role-name-locked"
                className="text-muted-foreground text-xs"
              >
                A default Role keeps its name. Duplicate it to make one with
                another name.
              </p>
            ) : null}
            <FieldError message={errors.name?.message} />
          </div>
          <DepartmentField
            form={form}
            current={department}
            prefilled={departmentPrefilled}
            readOnly={readOnly}
          />
          <div className="space-y-1.5">
            <Label htmlFor="role-description">Description</Label>
            <Textarea
              id="role-description"
              rows={2}
              placeholder="What people on this Role do"
              readOnly={readOnly}
              aria-invalid={errors.description != null}
              {...form.register("description")}
            />
            <FieldError message={errors.description?.message} />
          </div>
        </div>
      </div>
      <section aria-labelledby="role-permissions" className="space-y-2">
        <div className="space-y-1">
          <h2 id="role-permissions" className="font-semibold">
            Permission Matrix
          </h2>
          <p className="text-muted-foreground text-sm">
            {readOnly
              ? "What Employees on this Role may do when they sign in."
              : "Tick what Employees on this Role may do when they sign in. You can only give what you can do yourself."}
          </p>
        </div>
        {role?.isOwner === true ? (
          // The Owner's access is their own rule, not cells (ADR CM-0062 §3).
          <p className="bg-card rounded-lg border px-4 py-3 text-sm">
            The Owner can do everything. This Role cannot be changed, and only
            Transfer ownership gives it to someone else.
          </p>
        ) : (
          <RolePermissions form={form} readOnly={readOnly} />
        )}
      </section>
      {banner}
      <FormAlert message={errors.root?.message} />
      <div className="flex flex-wrap gap-2">
        {readOnly ? null : (
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : role == null ? "Add Role" : "Save"}
          </Button>
        )}
        <Link
          href={ROLES_PATH}
          className={buttonVariants({ variant: "outline" })}
        >
          {readOnly ? "Back" : "Cancel"}
        </Link>
      </div>
    </form>
  );
}

function FormPage({
  title,
  watermark,
  meta,
  children,
}: {
  title: string;
  watermark?: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="w-full p-6">
      <div className="w-full max-w-7xl space-y-6">
        <PageHeader
          back={{ label: "Role Management", href: ROLES_PATH }}
          title={title}
          watermark={watermark}
          meta={meta}
        />
        {children}
      </div>
    </div>
  );
}

const NEW_ROLE_META =
  "Give it to Employees on Add Employee or an Employee's page.";

/** Add Role (ADR CM-0030). */
export function NewRoleScreen() {
  return (
    <AddRoleForm
      values={valuesOf(null)}
      department={null}
      meta={NEW_ROLE_META}
    />
  );
}

/**
 * Add Role from a Department on Role Management: that Department is filled
 * in (ADR CM-0069). One that is gone, or a list that fails, starts the form
 * with no Department.
 */
export function NewDepartmentRoleScreen({
  departmentId,
}: {
  departmentId: string;
}) {
  const query = useQuery(departmentsQuery);
  // Only the first read holds the form back. After a failed one, the
  // Department field reads the list again, which is pending once more.
  if (query.isPending && !query.isFetchedAfterMount)
    return <RoleFormSkeleton />;
  const department =
    query.data?.items.find((item) => item.id === departmentId) ?? null;
  return (
    <AddRoleForm
      values={{ ...valuesOf(null), departmentId: department?.id ?? "" }}
      department={department}
      departmentPrefilled
      meta={NEW_ROLE_META}
    />
  );
}

/**
 * Duplicate: Add Role filled in from another Role, saved only when the
 * user adds it (ADR CM-0066). Suspends while the Role loads.
 */
export function DuplicateRoleScreen({ fromId }: { fromId: string }) {
  const { data } = useSuspenseQuery(roleQuery(fromId));
  return (
    <AddRoleForm
      values={copyValuesOf(data)}
      department={data.isOwner ? null : data.department}
      meta={`A copy of ${data.name}. Change what you need, then add it.`}
    />
  );
}

function AddRoleForm({
  values,
  department,
  departmentPrefilled,
  meta,
}: {
  values: Values;
  department: Role["department"];
  departmentPrefilled?: boolean;
  meta: string;
}) {
  const create = useCreateRole();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: values,
  });
  return (
    <FormPage title="Add Role" meta={meta}>
      <RoleForm
        form={form}
        role={null}
        department={department}
        departmentPrefilled={departmentPrefilled}
        readOnly={false}
        saving={create.isPending}
        onSave={async (input) => {
          showSavedRole(await create.mutateAsync(input), true);
        }}
      />
    </FormPage>
  );
}

/**
 * Edit Role. The save carries the version the form loaded; when someone
 * saved in between (409 STALE_ROLE) the form offers to reload theirs.
 */
export function EditRoleScreen({
  id,
  canUpdate,
  canSeeEmployees,
}: {
  id: string;
  canUpdate: boolean;
  /** Read on Employees: the count opens who is on the Role (ADR CM-0073). */
  canSeeEmployees: boolean;
}) {
  const { data, refetch, isRefetching } = useSuspenseQuery(roleQuery(id));
  const update = useUpdateRole(id);
  // The Owner Role cannot be edited (409 ROLE_OWNER_LOCKED).
  const canEdit = canUpdate && !data.isOwner;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(data),
  });
  const [stale, setStale] = useState(false);
  const [showEmployees, setShowEmployees] = useState(false);
  const count = canSeeEmployees ? (
    <Button
      type="button"
      variant="link"
      className="h-auto p-0 text-[length:inherit] underline"
      aria-haspopup="dialog"
      onClick={() => {
        setShowEmployees(true);
      }}
    >
      {employeeCount(data.employeeCount)}
    </Button>
  ) : (
    employeeCount(data.employeeCount)
  );

  const reload = async () => {
    const fresh = await refetch();
    if (fresh.data == null) return;
    form.reset(valuesOf(fresh.data));
    setStale(false);
  };

  return (
    <FormPage
      title={canEdit ? `Edit ${data.name}` : data.name}
      watermark="Role Management"
      meta={
        <span className="inline-flex items-center gap-1.5">
          <Users aria-hidden="true" className="size-4" />
          {data.employeeCount === 0 ? (
            "No Employees are on this Role yet."
          ) : (
            <span>
              {canEdit ? "Changes apply to the " : null}
              {count} on this Role.
            </span>
          )}
        </span>
      }
    >
      <RoleForm
        form={form}
        role={data}
        department={data.department}
        readOnly={!canEdit}
        saving={update.isPending}
        onSave={async (input) => {
          try {
            const saved = await update.mutateAsync({
              ...input,
              updatedAt: data.updatedAt,
            });
            showSavedRole(saved, false);
          } catch (error) {
            if (error instanceof QueryHttpError && error.code === "STALE_ROLE")
              setStale(true);
            throw error;
          }
        }}
        banner={
          stale ? (
            <Alert variant="destructive">
              <TriangleAlert aria-hidden="true" />
              <AlertTitle>Someone else changed this Role</AlertTitle>
              <AlertDescription>
                They saved it while you were editing. Reload to see their
                changes, then make yours again.
              </AlertDescription>
              <AlertAction>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isRefetching}
                  onClick={() => {
                    void reload();
                  }}
                >
                  <RefreshCw aria-hidden="true" />
                  Reload
                </Button>
              </AlertAction>
            </Alert>
          ) : null
        }
      />
      <RoleEmployeesSheet
        role={showEmployees ? data : null}
        onClose={() => {
          setShowEmployees(false);
        }}
      />
    </FormPage>
  );
}
