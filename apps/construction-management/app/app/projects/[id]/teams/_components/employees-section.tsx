"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { MoreHorizontal, Plus, Search } from "lucide-react";
import { MagnifyingGlassIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { useDeferredValue, useState, useTransition } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EmptyState } from "@repo/ui/components/empty-state";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";

import { TransferDialog } from "@/app/app/staff/employees/_components/transfer-dialog";
import {
  ALL_ROLES,
  OTHER_ROLES,
  PROJECT_EMPLOYEES_PAGE_SIZE,
  projectEmployeesQuery,
  useReloadProjectResources,
  type ProjectEmployee,
} from "@/src/queries/project-resources";
import { projectQuery } from "@/src/queries/projects";

import { AddEmployeesDialog } from "./add-employees-dialog";
import { employeeDetail, sinceLabel } from "./employee-lines";
import { RemoveEmployeeDialog } from "./remove-employee-dialog";
import { TeamRow } from "./team-row";
import type { RoleTab } from "./team-tabs";
import { employeePagePath } from "@/lib/staff-nav";

type Position = { after?: string; before?: string; page: number };

const FIRST: Position = { page: 0 };

/** The category filter's value for every Labour Category. */
const ANY_CATEGORY = "any";

function EmployeeRow({
  employee,
  showRole,
  canEdit,
  canOpenEmployees,
  canTransfer,
  onRemove,
  onTransfer,
}: {
  employee: ProjectEmployee;
  /** Left out in a list of one Role. */
  showRole: boolean;
  canEdit: boolean;
  canOpenEmployees: boolean;
  canTransfer: boolean;
  onRemove: () => void;
  onTransfer: () => void;
}) {
  return (
    <TeamRow
      name={employee.name}
      href={canOpenEmployees ? employeePagePath(employee.id) : null}
      detail={[
        employeeDetail(employee, { showRole }),
        sinceLabel(employee.since),
      ]
        .filter(Boolean)
        .join(" · ")}
      badges={!employee.isActive && <Badge variant="outline">Inactive</Badge>}
      actions={
        (canEdit || canTransfer) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${employee.name}`}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {canTransfer && (
                <DropdownMenuItem onClick={onTransfer}>
                  Transfer to another Project
                </DropdownMenuItem>
              )}
              {canEdit && (
                <DropdownMenuItem variant="destructive" onClick={onRemove}>
                  Remove from Project
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }
    />
  );
}

function CategoryFilter({
  title,
  categories,
  value,
  onChange,
}: {
  title: string;
  categories: RoleTab["labourCategories"];
  value: string;
  onChange: (value: string) => void;
}) {
  const items = [
    { value: ANY_CATEGORY, label: "All categories" },
    ...categories.map((category) => ({
      value: category.id,
      label: `${category.name} (${String(category.total)})`,
    })),
  ];
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        onChange(next ?? ANY_CATEGORY);
      }}
    >
      <SelectTrigger
        aria-label={`Labour Category of ${title}`}
        className="h-10 w-full min-w-0 sm:w-52"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * One Role tab of the Employees on a Project (ADR CM-0038 §2, CM-0055 §5,
 * CM-0067), by name, 50 a page: search by name, Employee Id or mobile,
 * filter by Labour Category when any of them has one, page with
 * Previous and Next. Add picks many at once from a date; a row's menu
 * removes one after a Last day or opens the Transfer dialog. Every change
 * writes the same history as Edit Employee.
 */
export function EmployeesSection({
  projectId,
  tab,
  today,
  canEdit,
  canPickEmployees,
  canOpenEmployees,
  canTransfer,
}: {
  projectId: string;
  tab: RoleTab;
  /** The Company's today, the dialogs' default date. */
  today: string;
  canEdit: boolean;
  /** The Add Employees picker reads the register: Employees Read. */
  canPickEmployees: boolean;
  /** The Employee page needs Employees Read. */
  canOpenEmployees: boolean;
  /** Transfer on the Project's Employees (`employee.employee`). */
  canTransfer: boolean;
}) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [picked, setPicked] = useState(ANY_CATEGORY);
  // A category nobody here is in any more leaves the filter, and the list.
  const category = tab.labourCategories.some((item) => item.id === picked)
    ? picked
    : ANY_CATEGORY;
  const deferredCategory = useDeferredValue(category);
  const [position, setPosition] = useState<Position>(FIRST);
  const [isPaging, startPaging] = useTransition();
  const { data } = useSuspenseQuery(
    projectEmployeesQuery(projectId, tab.key, {
      search: deferredSearch,
      ...(deferredCategory === ANY_CATEGORY
        ? {}
        : { labourCategoryId: deferredCategory }),
      ...(position.after == null ? {} : { after: position.after }),
      ...(position.before == null ? {} : { before: position.before }),
    }),
  );
  const project = useQuery({
    ...projectQuery(projectId),
    enabled: canTransfer,
  });
  const reload = useReloadProjectResources(projectId);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<ProjectEmployee | null>(null);
  const [transferring, setTransferring] = useState<ProjectEmployee | null>(
    null,
  );
  const searching = deferredSearch.trim() !== "";
  const filtering = searching || deferredCategory !== ANY_CATEGORY;
  const first = position.page * PROJECT_EMPLOYEES_PAGE_SIZE + 1;
  const last = first + data.items.length - 1;
  const stale =
    search !== deferredSearch || category !== deferredCategory || isPaging;
  // A new filter starts on its first page, keeping this one on screen
  // until it loads.
  const toFirstPage = () => {
    startPaging(() => {
      setPosition(FIRST);
    });
  };

  return (
    <section
      aria-label={tab.title}
      className="bg-card w-full min-w-0 space-y-4 rounded-xl border p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-muted-foreground min-w-0 flex-1 basis-64 text-sm">
          {tab.description}
        </p>
        {canEdit && canPickEmployees && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Plus aria-hidden="true" />
            Add {tab.title}
          </Button>
        )}
      </div>
      {tab.total > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <InputGroup className="sm:max-w-sm">
            <InputGroupAddon>
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label={`Search ${tab.title} on this Project`}
              placeholder="Search name, Employee Id or mobile"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                toFirstPage();
              }}
            />
          </InputGroup>
          {tab.labourCategories.length > 0 && (
            <CategoryFilter
              title={tab.title}
              categories={tab.labourCategories}
              value={category}
              onChange={(next) => {
                setPicked(next);
                toFirstPage();
              }}
            />
          )}
        </div>
      )}
      {data.items.length === 0 ? (
        <EmptyState
          className="bg-card border"
          icon={filtering ? MagnifyingGlassIcon : UsersThreeIcon}
          size="md"
          tone={filtering ? "neutral" : "violet"}
          title={
            searching
              ? `No ${tab.title} match “${deferredSearch.trim()}”`
              : filtering
                ? `No ${tab.title} in this Labour Category`
                : `No ${tab.title} on this Project`
          }
          description={
            searching
              ? "Search by name, Employee Id or mobile."
              : filtering
                ? "Choose another Labour Category."
                : canEdit && canPickEmployees
                  ? tab.emptyAddDescription
                  : `Nobody has put ${tab.title} on this Project yet.`
          }
        />
      ) : (
        <ul
          aria-label={tab.title}
          aria-busy={stale}
          className={`bg-card divide-y overflow-hidden rounded-lg border transition-opacity ${stale ? "opacity-60" : ""}`}
        >
          {data.items.map((employee) => (
            <EmployeeRow
              key={employee.id}
              employee={employee}
              showRole={tab.key === ALL_ROLES || tab.key === OTHER_ROLES}
              canEdit={canEdit}
              canOpenEmployees={canOpenEmployees}
              canTransfer={canTransfer}
              onRemove={() => {
                setRemoving(employee);
              }}
              onTransfer={() => {
                setTransferring(employee);
              }}
            />
          ))}
        </ul>
      )}
      {(data.prevCursor != null || data.nextCursor != null) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {first}–{last} of {data.total}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={data.prevCursor == null || isPaging}
              onClick={() => {
                const before = data.prevCursor;
                if (before == null) return;
                startPaging(() => {
                  setPosition({
                    before,
                    page: Math.max(0, position.page - 1),
                  });
                });
              }}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={data.nextCursor == null || isPaging}
              onClick={() => {
                const after = data.nextCursor;
                if (after == null) return;
                startPaging(() => {
                  setPosition({ after, page: position.page + 1 });
                });
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}
      {canEdit && canPickEmployees && (
        <AddEmployeesDialog
          projectId={projectId}
          tab={tab}
          today={today}
          open={adding}
          onOpenChange={setAdding}
        />
      )}
      {canEdit && (
        <RemoveEmployeeDialog
          projectId={projectId}
          employee={removing}
          today={today}
          onClose={() => {
            setRemoving(null);
          }}
        />
      )}
      {canTransfer && (
        <TransferDialog
          employees={
            transferring == null
              ? []
              : [
                  {
                    id: transferring.id,
                    name: transferring.name,
                    projects: [
                      {
                        id: projectId,
                        name: project.data?.name ?? "this Project",
                      },
                    ],
                  },
                ]
          }
          fromProjectId={projectId}
          open={transferring != null}
          onOpenChange={(open) => {
            if (!open) setTransferring(null);
          }}
          onTransferred={() => {
            void reload();
          }}
        />
      )}
    </section>
  );
}
