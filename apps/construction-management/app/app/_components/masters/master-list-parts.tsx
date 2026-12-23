"use client";

import type { Icon } from "@phosphor-icons/react";
import { MoreHorizontal, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  EmptyState,
  type EmptyStateTone,
} from "@repo/ui/components/empty-state";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { cn } from "@repo/ui/lib/utils";

import { FormAlert } from "@/components/auth/form-alert";
import type { AppHref } from "@/lib/page-href";

export const byName = new Intl.Collator("en", {
  sensitivity: "base",
  numeric: true,
});

export function MasterSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <InputGroup className="sm:max-w-xs">
      <InputGroupAddon>
        <Search aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </InputGroup>
  );
}

export function MasterEmpty({
  icon,
  title,
  description,
  action,
  tone,
}: {
  icon: Icon;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: EmptyStateTone;
}) {
  return (
    <EmptyState
      icon={icon}
      tone={tone}
      title={title}
      description={description}
      actions={action}
      className="bg-card border"
    />
  );
}

/** One row: name, details, badges, and the row menu. Disabled rows are muted. */
export function MasterRow({
  name,
  href,
  details,
  isSeed = false,
  seedLabel = "Default",
  disabled,
  busy,
  onEdit,
  editLabel,
  moreActions = [],
  onToggle,
  onDelete,
}: {
  name: string;
  /** The row's own page, linked from its name. */
  href?: AppHref;
  details?: ReactNode;
  isSeed?: boolean;
  /** The seed row's badge: "Default", or "System" for departments. */
  seedLabel?: string;
  disabled: boolean;
  busy: boolean;
  /** Absent for seed rows, and when the viewer may not edit the row. */
  onEdit?: () => void;
  editLabel: string;
  /** Menu items after the edit item, e.g. "Assign Projects". */
  moreActions?: readonly { label: string; onSelect: () => void }[];
  /** Absent when the viewer may not disable or enable the row. */
  onToggle?: () => void;
  /** Absent for seed rows, and when the viewer may not delete the row. */
  onDelete?: () => void;
}) {
  return (
    <li
      className="flex items-center gap-3 px-4 py-3"
      data-disabled={disabled ? "" : undefined}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p
          className={cn(
            "truncate font-medium",
            disabled ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {href == null ? (
            name
          ) : (
            <Link href={href} className="hover:underline">
              {name}
            </Link>
          )}
        </p>
        {details}
        {isSeed || disabled ? (
          <div className="flex flex-wrap gap-1.5">
            {isSeed ? <Badge variant="secondary">{seedLabel}</Badge> : null}
            {disabled ? <Badge variant="outline">Disabled</Badge> : null}
          </div>
        ) : null}
      </div>
      {onEdit == null &&
      moreActions.length === 0 &&
      onToggle == null &&
      onDelete == null ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={busy}
                aria-label={`Actions for ${name}`}
              />
            }
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {onEdit != null ? (
              <DropdownMenuItem onClick={onEdit}>{editLabel}</DropdownMenuItem>
            ) : null}
            {moreActions.map((action) => (
              <DropdownMenuItem key={action.label} onClick={action.onSelect}>
                {action.label}
              </DropdownMenuItem>
            ))}
            {onToggle != null ? (
              <DropdownMenuItem onClick={onToggle}>
                {disabled ? "Enable" : "Disable"}
              </DropdownMenuItem>
            ) : null}
            {onDelete != null ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onDelete}>
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

/** Asks before a delete; shows why the server refused (in use). */
export function ConfirmDeleteDialog({
  name,
  verb = "Delete",
  description,
  error,
  pending,
  onConfirm,
  onClose,
}: {
  /** Null while closed. */
  name: string | null;
  /** The word on the title and the button. */
  verb?: "Delete" | "Remove";
  description: string;
  error: string | undefined;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AlertDialog
      open={name != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {verb} {name ?? ""}?
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={onConfirm}
          >
            {verb}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
