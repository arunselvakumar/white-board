"use client";

import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { ChevronRight, Search } from "lucide-react";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/collapsible";
import { EmptyState } from "@repo/ui/components/empty-state";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { cn } from "@repo/ui/lib/utils";

import {
  MANAGE_DEPARTMENTS_MENU,
  categoriesAround,
  effectiveGrants,
  filterMenus,
  grantedCount,
  groupState,
  matrixDepartments,
  setGroup,
  toggleCell,
  type MatrixCategory,
} from "@/lib/permission-matrix";
import {
  MENUS,
  type MenuCategory,
  type PermissionGrants,
} from "@/src/shared-kernel/access";

import {
  DepartmentPermissions,
  type DepartmentAccess,
} from "./department-permissions";
import {
  GroupCheckbox,
  PermissionTable,
  type Toggle,
} from "./permission-table";

function CategorySection({
  category,
  value,
  open,
  onOpenChange,
  readOnly,
  onToggle,
  onChange,
}: {
  /** The category with the menus the search left. */
  category: MatrixCategory;
  value: PermissionGrants;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readOnly: boolean;
  onToggle: Toggle;
  onChange: (next: PermissionGrants) => void;
}) {
  const headingId = useId();
  // The count covers every menu of the category, not only the matches.
  const allMenus = useMemo(
    () =>
      MENUS.filter(
        (menu) =>
          menu.category === category.key &&
          menu.key !== MANAGE_DEPARTMENTS_MENU,
      ),
    [category.key],
  );
  const granted = grantedCount(value, allMenus);
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card overflow-hidden rounded-xl border"
    >
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div className="bg-muted/40 flex flex-wrap items-center gap-3 px-2 py-1.5">
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="h-auto gap-2 px-2 py-1.5 font-semibold [&[data-panel-open]>svg]:rotate-90"
              />
            }
          >
            <ChevronRight aria-hidden="true" className="transition-transform" />
            <span id={headingId}>{category.label}</span>
            <Badge variant={granted > 0 ? "default" : "secondary"}>
              {granted}
              <span className="sr-only"> granted</span>
            </Badge>
          </CollapsibleTrigger>
          {readOnly ? null : (
            <span className="text-muted-foreground ml-auto flex items-center gap-2 pr-2 text-sm">
              <GroupCheckbox
                label={`Select all in ${category.label}`}
                state={groupState(value, category.menus)}
                onChange={(on) => {
                  onChange(setGroup(value, category.menus, on));
                }}
              />
              <span aria-hidden="true">All</span>
            </span>
          )}
        </div>
        <CollapsibleContent>
          <PermissionTable
            category={category}
            value={value}
            readOnly={readOnly}
            onToggle={onToggle}
            onChange={onChange}
          />
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

/**
 * The Permission Matrix (ADR CM-0003): menus grouped by category, one column
 * per flag, a checkbox only where the menu supports the flag. What is in a
 * department is under Departments, behind that department's switch (ADR
 * CM-0072). Controlled; on Add Role and Edit Role, read-only without
 * Update on Role Management.
 */
export function PermissionMatrix({
  value,
  offDepartments,
  onChange,
  onOffDepartmentsChange,
  readOnly = false,
  className,
}: DepartmentAccess & {
  readOnly?: boolean;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<MenuCategory>>(
    () => new Set(),
  );
  const { before, after, departments, showManage } = useMemo(() => {
    const menus = filterMenus(MENUS, query);
    return {
      ...categoriesAround(menus),
      departments: matrixDepartments(query),
      showManage: menus.some((menu) => menu.key === MANAGE_DEPARTMENTS_MENU),
    };
  }, [query]);
  const searching = query.trim() !== "";
  // What the Role gives; ticks in a switched-off department give nothing.
  const total = grantedCount(effectiveGrants(value, offDepartments), MENUS);

  // Rows get one stable toggle, so only the clicked row re-renders.
  const latest = useRef({ value, onChange, readOnly });
  useLayoutEffect(() => {
    latest.current = { value, onChange, readOnly };
  });
  const onToggle = useCallback<Toggle>((menu, flag, on) => {
    const current = latest.current;
    if (current.readOnly) return;
    current.onChange(toggleCell(current.value, menu, flag, on));
  }, []);

  const section = (category: MatrixCategory) => (
    <CategorySection
      key={category.key}
      category={category}
      value={value}
      open={searching || !collapsed.has(category.key)}
      onOpenChange={(open) => {
        setCollapsed((previous) => {
          const next = new Set(previous);
          if (open) next.delete(category.key);
          else next.add(category.key);
          return next;
        });
      }}
      readOnly={readOnly}
      onToggle={onToggle}
      onChange={onChange}
    />
  );
  const showDepartments = departments.length > 0 || showManage;

  return (
    <div className={cn("min-w-0 space-y-3", className)}>
      <div className="flex flex-wrap items-center gap-3">
        <InputGroup className="w-full sm:max-w-xs">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search menus"
            placeholder="Search menus"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </InputGroup>
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {total === 1 ? "1 permission" : `${String(total)} permissions`}{" "}
          granted
        </p>
        {readOnly ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="sm:ml-auto"
            disabled={grantedCount(value, MENUS) === 0}
            onClick={() => {
              onChange({});
            }}
          >
            Clear all
          </Button>
        )}
      </div>
      {before.length + after.length === 0 && !showDepartments ? (
        <EmptyState
          icon={MagnifyingGlassIcon}
          tone="neutral"
          title={`No menu matches “${query.trim()}”.`}
          className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
        />
      ) : null}
      {before.map(section)}
      {showDepartments ? (
        <DepartmentPermissions
          departments={departments}
          showManage={showManage}
          searching={searching}
          readOnly={readOnly}
          onToggle={onToggle}
          value={value}
          offDepartments={offDepartments}
          onChange={onChange}
          onOffDepartmentsChange={onOffDepartmentsChange}
        />
      ) : null}
      {after.map(section)}
    </div>
  );
}
