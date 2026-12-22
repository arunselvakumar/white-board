"use client";

import { useId, useState } from "react";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Label } from "@repo/ui/components/label";
import { Switch } from "@repo/ui/components/switch";
import { cn } from "@repo/ui/lib/utils";

import { departmentStatus } from "@/lib/department-status";
import {
  MANAGE_DEPARTMENTS_MENU,
  groupState,
  maskOf,
  setGroup,
  type MatrixDepartment,
} from "@/lib/permission-matrix";
import {
  FLAG_LABELS,
  fromMask,
  hasFlag,
  menuByKey,
  type AccessDepartment,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

import {
  GroupCheckbox,
  PermissionTable,
  type Toggle,
} from "./permission-table";

export type DepartmentAccess = {
  value: PermissionGrants;
  offDepartments: readonly AccessDepartment[];
  onChange: (next: PermissionGrants) => void;
  onOffDepartmentsChange: (next: AccessDepartment[]) => void;
};

function DepartmentCard({
  department,
  searching,
  readOnly,
  onToggle,
  value,
  offDepartments,
  onChange,
  onOffDepartmentsChange,
}: DepartmentAccess & {
  department: MatrixDepartment;
  searching: boolean;
  readOnly: boolean;
  onToggle: Toggle;
}) {
  const id = useId();
  const on = !offDepartments.includes(department.key);
  const [opened, setOpened] = useState(on);
  const open = searching || opened;
  const menus = department.groups.flatMap((group) => group.menus);
  const status = departmentStatus(department.key, value, offDepartments);
  return (
    <section
      aria-labelledby={`${id}-name`}
      className="overflow-hidden rounded-xl border"
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3",
          on && "bg-muted/40",
        )}
      >
        <Switch
          aria-labelledby={`${id}-name`}
          aria-describedby={`${id}-status`}
          checked={on}
          readOnly={readOnly}
          onCheckedChange={(checked) => {
            onOffDepartmentsChange(
              checked
                ? offDepartments.filter((key) => key !== department.key)
                : [...offDepartments, department.key],
            );
            setOpened(checked);
          }}
        />
        <div className="min-w-0 flex-1 basis-56">
          <h4 id={`${id}-name`} className="font-semibold">
            {department.label}
          </h4>
          <p
            id={`${id}-status`}
            aria-live="polite"
            className={cn(
              "text-sm",
              status.hidden
                ? "text-amber-800 dark:text-amber-300"
                : "text-muted-foreground",
            )}
          >
            {status.text}
            {department.key === "human_resources" && !on
              ? " A Project's Teams page also stops offering Employees and Vendors to add."
              : null}
          </p>
        </div>
        {on && !readOnly ? (
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            <GroupCheckbox
              label={`Select all in ${department.label}`}
              state={groupState(value, menus)}
              onChange={(all) => {
                onChange(setGroup(value, menus, all));
              }}
            />
            <span aria-hidden="true">All</span>
          </span>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={`${id}-features`}
          aria-label={`${open ? "Hide" : "Show"} features of ${department.label}`}
          disabled={searching}
          onClick={() => {
            setOpened(!open);
          }}
        >
          {open ? "Hide features" : "Show features"}
        </Button>
      </div>
      <div id={`${id}-features`} hidden={!open}>
        {open
          ? department.groups.map((group) => (
              <div key={group.key} className="border-t">
                {department.groups.length > 1 || searching ? (
                  <h5 className="text-primary px-4 pt-3 pb-2 text-sm font-semibold">
                    {group.label}
                  </h5>
                ) : null}
                <PermissionTable
                  category={group}
                  value={value}
                  readOnly={readOnly}
                  disabled={!on}
                  onToggle={onToggle}
                  onChange={onChange}
                />
              </div>
            ))
          : null}
      </div>
    </section>
  );
}

/** Manage Departments: the list itself, behind no department's switch. */
function ManageDepartmentsRow({
  value,
  readOnly,
  onToggle,
}: {
  value: PermissionGrants;
  readOnly: boolean;
  onToggle: Toggle;
}) {
  const id = useId();
  const menu = menuByKey(MANAGE_DEPARTMENTS_MENU);
  if (menu == null) return null;
  const mask = maskOf(value, menu);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border px-4 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <h4 className="font-semibold">{menu.label}</h4>
        <p className="text-muted-foreground text-sm">
          The list of departments itself, not what is in them.
        </p>
      </div>
      {fromMask(menu.supported).map((flag) => (
        <span key={flag} className="flex items-center gap-2">
          <Checkbox
            id={`${id}-${flag}`}
            aria-label={`${FLAG_LABELS[flag]} — ${menu.label}`}
            checked={hasFlag(mask, flag)}
            readOnly={readOnly}
            onCheckedChange={(checked) => {
              onToggle(menu, flag, checked);
            }}
          />
          <Label htmlFor={`${id}-${flag}`} className="font-normal">
            {FLAG_LABELS[flag]}
          </Label>
        </span>
      ))}
    </div>
  );
}

/**
 * Departments in the Permission Matrix (ADR CM-0072): a switch for each
 * department with screens, and what the Role may do inside it. Switched
 * off, a department is hidden whatever is ticked; the ticks stay for when
 * it is switched on again.
 */
export function DepartmentPermissions({
  departments,
  showManage,
  searching,
  readOnly,
  onToggle,
  ...access
}: DepartmentAccess & {
  /** What the search left of each. */
  departments: readonly MatrixDepartment[];
  showManage: boolean;
  searching: boolean;
  readOnly: boolean;
  onToggle: Toggle;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card space-y-3 rounded-xl border p-3 sm:p-4"
    >
      <div className="px-1">
        <h3 id={headingId} className="font-semibold">
          Departments
        </h3>
        <p className="text-muted-foreground text-sm">
          {readOnly
            ? "The departments this Role may open, and what they can do inside. A department that is off is hidden completely."
            : "Turn on the departments this Role may open, then tick what they can do inside. A department that is off is hidden completely."}
        </p>
      </div>
      {departments.map((department) => (
        <DepartmentCard
          key={department.key}
          department={department}
          searching={searching}
          readOnly={readOnly}
          onToggle={onToggle}
          {...access}
        />
      ))}
      {showManage ? (
        <ManageDepartmentsRow
          value={access.value}
          readOnly={readOnly}
          onToggle={onToggle}
        />
      ) : null}
      {searching ? null : (
        <p className="text-muted-foreground px-1 text-sm">
          Management, Project and Execution, and departments you add yourself
          have no screens yet, so there is nothing to turn on for them.
        </p>
      )}
    </section>
  );
}
