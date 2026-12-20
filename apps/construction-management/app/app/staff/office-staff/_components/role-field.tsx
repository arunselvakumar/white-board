"use client";

import { ArrowUpRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";

import { FieldError } from "@/components/auth/field-error";
import { FormSection } from "@/components/forms/form-section";
import { PermissionMatrix } from "@/app/app/staff/_components/permission-matrix";
import { ROLES_PATH } from "@/lib/staff-nav";
import type { Role } from "@/src/queries/roles";

/** The seeded Role HRMS Team Members start on (ADR CM-0030 §1). */
export const HRMS_STAFF_ROLE_NAME = "HRMS Staff";

export function hrmsStaffRoleId(roles: readonly Role[]): string | null {
  return roles.find((role) => role.name === HRMS_STAFF_ROLE_NAME)?.id ?? null;
}

const noop = () => undefined;

/**
 * The Role card: pick a Role, and see what it lets them do, the Role's
 * Permission Matrix, read-only. The matrix is changed on Role Management,
 * for everyone on it. On Add Staff it folds away (`previewOpen` false) so
 * the Sign-in card stays close.
 */
export function RoleField({
  id,
  roles,
  value,
  onChange,
  error,
  canAddRole,
  disabled = false,
  previewOpen = true,
}: {
  id: string;
  roles: readonly Role[];
  value: string | null;
  onChange: (roleId: string) => void;
  error?: string;
  /** Role Management Create: offers Add a Role when there are none. */
  canAddRole: boolean;
  /** The Role is shown but cannot be changed. */
  disabled?: boolean;
  /** Whether "What this Role may do" starts open. */
  previewOpen?: boolean;
}) {
  const items = roles.map((role) => ({ value: role.id, label: role.name }));
  const chosen = roles.find((role) => role.id === value) ?? null;
  const [open, setOpen] = useState(previewOpen);
  return (
    <FormSection title="Role" required>
      <div className="space-y-6">
        <div className="max-w-md space-y-1.5">
          <Label htmlFor={id} className="sr-only">
            Role
          </Label>
          <Select
            items={items}
            value={value}
            disabled={disabled}
            onValueChange={(next) => {
              if (next != null) onChange(next);
            }}
          >
            <SelectTrigger
              id={id}
              className="w-full min-w-0"
              aria-required
              aria-describedby={`${id}-hint`}
            >
              <SelectValue placeholder="Choose a Role" />
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              aria-label="Roles"
            >
              {roles.map((role) => (
                <SelectItem
                  key={role.id}
                  value={role.id}
                  tag={role.isSeed ? "Default" : undefined}
                >
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p id={`${id}-hint`} className="text-muted-foreground text-xs">
            {chosen?.description != null && chosen.description !== ""
              ? chosen.description
              : "What they may do comes from their Role."}
          </p>
          <FieldError message={error} />
          {roles.length === 0 && (
            <p className="text-muted-foreground text-xs">
              No Roles yet.{" "}
              {canAddRole ? (
                <>
                  <Link
                    href={`${ROLES_PATH}/new`}
                    className="text-primary underline underline-offset-4"
                  >
                    Add a Role
                  </Link>{" "}
                  first.
                </>
              ) : (
                "Ask the Owner to add one first."
              )}
            </p>
          )}
        </div>
        {chosen != null && (
          <Button
            type="button"
            variant="outline"
            aria-expanded={open}
            aria-controls={`${id}-preview-panel`}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? "Hide what this Role may do" : "Show what this Role may do"}
            <ChevronDown
              aria-hidden="true"
              className={
                open
                  ? "rotate-180 transition-transform"
                  : "transition-transform"
              }
            />
          </Button>
        )}
        {chosen != null && open && (
          <section
            id={`${id}-preview-panel`}
            aria-labelledby={`${id}-preview`}
            className="space-y-2"
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="space-y-1">
                <h3 id={`${id}-preview`} className="font-semibold">
                  What this Role may do
                </h3>
                <p className="text-muted-foreground text-sm">
                  Everyone on this Role gets the same access. Change it on Role
                  Management.
                </p>
              </div>
              <Link
                href={`${ROLES_PATH}/${encodeURIComponent(chosen.id)}`}
                className="text-primary inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
              >
                Open in Role Management
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <PermissionMatrix
              value={chosen.permissions}
              onChange={noop}
              readOnly
            />
          </section>
        )}
      </div>
    </FormSection>
  );
}
