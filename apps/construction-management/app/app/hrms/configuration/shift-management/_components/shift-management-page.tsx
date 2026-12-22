"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ClockCounterClockwiseIcon,
  ClockIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react/ssr";
import { CalendarClock, History } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Label } from "@repo/ui/components/label";
import { EmptyState } from "@repo/ui/components/empty-state";

import { MasterSearch } from "@/app/app/_components/masters/master-list-parts";
import { HRMS_PATH } from "@/lib/hrms-nav";
import {
  hrmsRotationTemplatesQuery,
  hrmsShiftAssignmentsQuery,
  hrmsShiftTemplatesQuery,
  type HrmsMemberAssignments,
  type HrmsShiftAssignment,
} from "@/src/queries/hrms-shifts";

import { AssignShiftDialog } from "./assign-shift-dialog";
import {
  HrmsEmpty,
  HrmsPage,
  formatDate,
} from "@/app/app/hrms/_components/hrms-parts";

function kindLabel(assignment: HrmsShiftAssignment): string {
  return assignment.kind === "shift" ? "shift" : "rotation";
}

function currentLine(item: HrmsMemberAssignments): string {
  if (item.current == null) return "Standard day from Human Resources Settings";
  return `${item.current.templateName} (${kindLabel(item.current)}) since ${formatDate(item.current.effectiveFrom)}`;
}

function HistoryDialog({
  item,
  onClose,
}: {
  item: HrmsMemberAssignments;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Shift history of {item.member.name}</DialogTitle>
          <DialogDescription>
            Newest first. Before the first one, the Human Resources Settings day
            applied.
          </DialogDescription>
        </DialogHeader>
        {item.history.length === 0 ? (
          <EmptyState
            icon={ClockCounterClockwiseIcon}
            tone="teal"
            size="sm"
            title="No shift assigned yet; the Human Resources Settings day applies."
          />
        ) : (
          <ol
            aria-label="Shift history"
            className="bg-card divide-y rounded-lg border"
          >
            {item.history.map((entry) => (
              <li key={entry.id} className="space-y-0.5 px-3 py-2.5">
                <p className="font-medium">
                  {entry.templateName}{" "}
                  <span className="text-muted-foreground font-normal">
                    ({kindLabel(entry)})
                  </span>
                </p>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {formatDate(entry.effectiveFrom)} –{" "}
                  {entry.effectiveTo == null
                    ? "until changed"
                    : formatDate(entry.effectiveTo)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Every Team Member's shift or rotation today, what is planned, and the
 * history; select members and assign a shift or a rotation from a date, until
 * changed. Without `canAssign` it can only be read. Menu `hrms.shifts`.
 */
export function ShiftManagementPage({ canAssign }: { canAssign: boolean }) {
  const { data } = useSuspenseQuery(hrmsShiftAssignmentsQuery);
  const { data: shifts } = useSuspenseQuery(hrmsShiftTemplatesQuery);
  const { data: rotations } = useSuspenseQuery(hrmsRotationTemplatesQuery);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [history, setHistory] = useState<HrmsMemberAssignments | null>(null);
  const [notice, setNotice] = useState("");

  const activeShifts = shifts.items.filter((item) => item.isActive);
  const activeRotations = rotations.items.filter((item) => item.isActive);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.items.filter((item) =>
      item.member.name.toLowerCase().includes(needle),
    );
  }, [data.items, query]);
  const allShown =
    shown.length > 0 &&
    shown.every((item) => chosen.includes(item.member.memberId));

  if (activeShifts.length === 0 && activeRotations.length === 0)
    return (
      <HrmsPage
        title="Shift Management"
        description="Who works which shift or rotation, until changed."
      >
        <HrmsEmpty
          icon={ClockIcon}
          tone="teal"
          title="No active shifts or rotations"
          description={`Everyone works the standard day from Human Resources Settings.${canAssign ? " Add a shift or a rotation first, then assign it here." : ""}`}
          action={
            <Link
              href={`${HRMS_PATH}/configuration/shifts`}
              className={buttonVariants()}
            >
              Go to Shifts
            </Link>
          }
        />
      </HrmsPage>
    );

  const toggle = (memberId: string, on: boolean) => {
    setChosen((current) =>
      on
        ? [...new Set([...current, memberId])]
        : current.filter((id) => id !== memberId),
    );
  };

  return (
    <HrmsPage
      title="Shift Management"
      description="Who works which shift or rotation, until changed. Members without one work the standard day from Human Resources Settings."
      actions={
        canAssign ? (
          <Button
            type="button"
            disabled={chosen.length === 0}
            onClick={() => {
              setNotice("");
              setAssigning(true);
            }}
          >
            <CalendarClock aria-hidden="true" />
            {chosen.length === 0
              ? "Assign shift"
              : `Assign shift (${String(chosen.length)})`}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MasterSearch
          label="Search Team Members"
          value={query}
          onChange={setQuery}
        />
        {canAssign ? (
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox
              checked={allShown}
              onCheckedChange={(next) => {
                for (const item of shown) toggle(item.member.memberId, next);
              }}
            />
            Select all shown
          </Label>
        ) : null}
      </div>
      <p role="status" className="text-muted-foreground text-sm">
        {notice}
      </p>
      {shown.length === 0 ? (
        <EmptyState
          icon={MagnifyingGlassIcon}
          tone="neutral"
          title={`No Team Member matches “${query.trim()}”.`}
          className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
        />
      ) : (
        <ul
          aria-label="Team Members"
          className="bg-card divide-y rounded-xl border"
        >
          {shown.map((item) => {
            const id = `assign-member-${item.member.memberId}`;
            return (
              <li
                key={item.member.memberId}
                className="flex items-center gap-3 px-4 py-3"
              >
                {canAssign ? (
                  <Checkbox
                    id={id}
                    checked={chosen.includes(item.member.memberId)}
                    onCheckedChange={(next) => {
                      toggle(item.member.memberId, next);
                    }}
                  />
                ) : null}
                <div className="min-w-0 flex-1 space-y-1">
                  {canAssign ? (
                    <Label htmlFor={id} className="block truncate font-medium">
                      {item.member.name}
                    </Label>
                  ) : (
                    <p className="truncate text-sm font-medium">
                      {item.member.name}
                    </p>
                  )}
                  <p className="text-muted-foreground text-sm">
                    {currentLine(item)}
                  </p>
                  {item.upcoming == null ? null : (
                    <p className="text-sm">
                      From {formatDate(item.upcoming.effectiveFrom)}:{" "}
                      {item.upcoming.templateName} ({kindLabel(item.upcoming)})
                    </p>
                  )}
                  {item.member.memberType === "hrms" || !item.member.active ? (
                    <div className="flex flex-wrap gap-1.5">
                      {item.member.memberType === "hrms" ? (
                        <Badge variant="secondary">Human Resources only</Badge>
                      ) : null}
                      {item.member.active ? null : (
                        <Badge variant="outline">Joining Pending</Badge>
                      )}
                    </div>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`History of ${item.member.name}`}
                  onClick={() => {
                    setHistory(item);
                  }}
                >
                  <History />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {assigning ? (
        <AssignShiftDialog
          members={data.items
            .filter((item) => chosen.includes(item.member.memberId))
            .map((item) => item.member)}
          shifts={activeShifts}
          rotations={activeRotations}
          today={data.today}
          onClose={() => {
            setAssigning(false);
          }}
          onAssigned={() => {
            setNotice(
              `Assigned to ${String(chosen.length)} ${chosen.length === 1 ? "Team Member" : "Team Members"}.`,
            );
            setChosen([]);
            setAssigning(false);
          }}
        />
      ) : null}
      {history == null ? null : (
        <HistoryDialog
          item={history}
          onClose={() => {
            setHistory(null);
          }}
        />
      )}
    </HrmsPage>
  );
}
