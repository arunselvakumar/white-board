"use client";

import { memo } from "react";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { cn } from "@repo/ui/lib/utils";

import {
  columnState,
  maskOf,
  setColumn,
  type GroupState,
  type MatrixCategory,
} from "@/lib/permission-matrix";
import {
  FLAG_LABELS,
  hasFlag,
  type Flag,
  type Menu,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

import {
  MATRIX_STICKY_CELL,
  columnsOf,
  matrixMinWidth,
} from "./permission-table-layout";

export type Toggle = (menu: Menu, flag: Flag, on: boolean) => void;

/** One menu's row. Memoised on its mask, so a click re-renders one row. */
const MatrixRow = memo(function MatrixRow({
  menu,
  columns,
  mask,
  readOnly,
  disabled,
  onToggle,
}: {
  menu: Menu;
  columns: readonly Flag[];
  mask: number;
  readOnly: boolean;
  disabled: boolean;
  onToggle: Toggle;
}) {
  return (
    <TableRow>
      <TableHead
        scope="row"
        className={cn(
          MATRIX_STICKY_CELL,
          "font-normal whitespace-normal",
          disabled && "text-muted-foreground",
        )}
      >
        {menu.label}
      </TableHead>
      {columns.map((flag) => (
        <TableCell key={flag} className="w-20 text-center">
          {hasFlag(menu.supported, flag) ? (
            <Checkbox
              className="mx-auto"
              aria-label={`${FLAG_LABELS[flag]} — ${menu.label}`}
              checked={hasFlag(mask, flag)}
              readOnly={readOnly}
              disabled={disabled}
              onCheckedChange={(checked) => {
                onToggle(menu, flag, checked);
              }}
            />
          ) : null}
        </TableCell>
      ))}
    </TableRow>
  );
});

export function GroupCheckbox({
  label,
  state,
  disabled = false,
  onChange,
}: {
  label: string;
  state: GroupState;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Checkbox
      aria-label={label}
      checked={state === "all"}
      indeterminate={state === "some"}
      disabled={disabled}
      onCheckedChange={() => {
        // A partly selected group selects everything on the first click.
        onChange(state !== "all");
      }}
    />
  );
}

/**
 * A group of menus as rows, one column per flag any of them supports (ADR
 * CM-0072). `disabled` is a department switched off: its ticks show and
 * cannot change.
 */
export function PermissionTable({
  category,
  label = category.label,
  value,
  readOnly,
  disabled = false,
  onToggle,
  onChange,
}: {
  category: MatrixCategory;
  /** Names the table and its select-alls for assistive tech. */
  label?: string;
  value: PermissionGrants;
  readOnly: boolean;
  disabled?: boolean;
  onToggle: Toggle;
  onChange: (next: PermissionGrants) => void;
}) {
  const columns = columnsOf(category);
  return (
    <Table
      aria-label={label}
      className="table-fixed border-t"
      style={{ minWidth: matrixMinWidth(columns.length) }}
    >
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(MATRIX_STICKY_CELL, "text-xs")}>
            Menu
          </TableHead>
          {columns.map((flag) => {
            const state = columnState(value, category.menus, flag);
            return (
              <TableHead
                key={flag}
                className="h-auto w-20 px-1 py-2 text-center align-top text-xs"
              >
                <span className="flex flex-col items-center gap-1.5">
                  <span className="leading-tight whitespace-normal">
                    {FLAG_LABELS[flag]}
                  </span>
                  {state == null || readOnly ? null : (
                    <GroupCheckbox
                      label={`Select all ${FLAG_LABELS[flag]} in ${label}`}
                      state={state}
                      disabled={disabled}
                      onChange={(on) => {
                        onChange(setColumn(value, category.menus, flag, on));
                      }}
                    />
                  )}
                </span>
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {category.menus.map((menu) => (
          <MatrixRow
            key={menu.key}
            menu={menu}
            columns={columns}
            mask={maskOf(value, menu)}
            readOnly={readOnly}
            disabled={disabled}
            onToggle={onToggle}
          />
        ))}
      </TableBody>
    </Table>
  );
}
