"use client";

import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { MapPinIcon } from "@phosphor-icons/react/ssr";
import { Building2, HardHat, Plus } from "lucide-react";
import { useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";

import type { RecordActions } from "@/lib/record-actions";
import { fieldForCode } from "@/lib/server-errors";
import type { BranchKind } from "@/src/hrms/domain/branch";
import {
  HRMS_BRANCHES_KEY,
  hrmsBranchesQuery,
  removeHrmsBranch,
  type HrmsBranch,
} from "@/src/queries/hrms-branches";

import { BranchDialog } from "./branch-dialog";
import { BranchMembersDialog } from "./branch-members-dialog";
import {
  ConfirmDialog,
  HrmsEmpty,
  HrmsPage,
  RowMenu,
} from "@/app/app/hrms/_components/hrms-parts";

function where(branch: HrmsBranch): string {
  const point = `${branch.latitude.toFixed(5)}, ${branch.longitude.toFixed(5)}`;
  return `${point} · ${branch.radiusMetres.toLocaleString("en-IN")} m radius`;
}

function FenceRow({
  branch,
  detail,
  onEdit,
  onMembers,
  onRemove,
}: {
  branch: HrmsBranch;
  detail: string | null;
  /** Each is absent when the viewer may not do it. */
  onEdit?: () => void;
  onMembers?: () => void;
  onRemove?: () => void;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate font-medium">{branch.name}</p>
        {detail == null ? null : (
          <p className="text-muted-foreground truncate text-sm">{detail}</p>
        )}
        <p className="text-muted-foreground text-xs tabular-nums">
          {where(branch)}
        </p>
      </div>
      <RowMenu
        name={branch.name}
        actions={[
          ...(onEdit == null
            ? []
            : [{ label: "Edit fence", onSelect: onEdit }]),
          ...(onMembers == null
            ? []
            : [{ label: "Members", onSelect: onMembers }]),
          ...(onRemove == null
            ? []
            : [
                {
                  label: "Remove fence",
                  onSelect: onRemove,
                  destructive: true,
                },
              ]),
        ]}
      />
    </li>
  );
}

/**
 * Office branches with the members who check in at each, and one site fence per
 * Project, changed as the Role allows. Menu `hrms.settings`.
 */
export function BranchesPage({
  actions,
  showMap = true,
}: {
  actions: RecordActions;
  showMap?: boolean;
}) {
  const { data } = useSuspenseQuery(hrmsBranchesQuery);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<{
    kind: BranchKind;
    branch: HrmsBranch | null;
  } | null>(null);
  const [members, setMembers] = useState<HrmsBranch | null>(null);
  const [removing, setRemoving] = useState<HrmsBranch | null>(null);
  const [removeError, setRemoveError] = useState<string | undefined>();
  const remove = useMutation({
    mutationFn: (id: string) => removeHrmsBranch(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: HRMS_BRANCHES_KEY });
      setRemoving(null);
    },
    onError: (error) => {
      setRemoveError(fieldForCode(error, {}).message);
    },
  });

  const offices = data.items.filter((item) => item.kind === "office_branch");
  const sites = data.items.filter((item) => item.kind === "project_site");
  const names = new Map(
    data.employees.map((employee) => [employee.memberId, employee.name]),
  );

  const addOffice = (
    <Button
      type="button"
      onClick={() => {
        setEditing({ kind: "office_branch", branch: null });
      }}
    >
      <Plus aria-hidden="true" />
      Add Branch
    </Button>
  );
  const addSite = (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        setEditing({ kind: "project_site", branch: null });
      }}
    >
      <HardHat aria-hidden="true" />
      Add site fence
    </Button>
  );

  const memberLine = (branch: HrmsBranch): string => {
    if (branch.memberIds.length === 0)
      return "No members linked: open to everyone not linked elsewhere";
    const first = branch.memberIds
      .slice(0, 2)
      .map((id) => names.get(id) ?? "Removed member");
    const rest = branch.memberIds.length - first.length;
    return `Members: ${first.join(", ")}${rest > 0 ? ` and ${String(rest)} more` : ""}`;
  };

  return (
    <HrmsPage
      title="Branches & Sites"
      description="Office branches and Project site fences. When GPS check-in is required, people check in only inside the fences that apply to them."
      actions={
        data.items.length === 0 || !actions.create ? null : (
          <>
            {addSite}
            {addOffice}
          </>
        )
      }
    >
      {data.items.length === 0 ? (
        <HrmsEmpty
          icon={MapPinIcon}
          tone="teal"
          title="No branches or site fences yet"
          description={
            actions.create
              ? "Add your office with its location and a radius. Add a site fence for each Project where Team Members check in."
              : undefined
          }
          action={
            actions.create ? (
              <div className="flex flex-wrap justify-center gap-2">
                {addOffice}
                {addSite}
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          <section aria-labelledby="hrms-offices" className="space-y-3">
            <div className="flex items-center gap-2">
              <Building2
                aria-hidden="true"
                className="text-muted-foreground size-4"
              />
              <h3 id="hrms-offices" className="font-semibold">
                Office branches
              </h3>
              <Badge variant="secondary">{offices.length}</Badge>
            </div>
            {offices.length === 0 ? (
              <EmptyState
                icon={MapPinIcon}
                tone="teal"
                size="md"
                title="No office branch yet."
                description="Members not on a Project need one to check in when GPS is required."
                className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
              />
            ) : (
              <ul
                aria-label="Office branches"
                className="bg-card divide-y rounded-xl border"
              >
                {offices.map((branch) => (
                  <FenceRow
                    key={branch.id}
                    branch={branch}
                    detail={memberLine(branch)}
                    onEdit={
                      actions.update
                        ? () => {
                            setEditing({ kind: "office_branch", branch });
                          }
                        : undefined
                    }
                    onMembers={
                      actions.update
                        ? () => {
                            setMembers(branch);
                          }
                        : undefined
                    }
                    onRemove={
                      actions.delete
                        ? () => {
                            setRemoveError(undefined);
                            setRemoving(branch);
                          }
                        : undefined
                    }
                  />
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="hrms-sites" className="space-y-3">
            <div className="flex items-center gap-2">
              <HardHat
                aria-hidden="true"
                className="text-muted-foreground size-4"
              />
              <h3 id="hrms-sites" className="font-semibold">
                Project sites
              </h3>
              <Badge variant="secondary">{sites.length}</Badge>
            </div>
            {sites.length === 0 ? (
              <EmptyState
                icon={MapPinIcon}
                tone="teal"
                size="md"
                title="No site fence yet."
                description="Team Members on a Project can check in at its site once it has one."
                className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm"
              />
            ) : (
              <ul
                aria-label="Project sites"
                className="bg-card divide-y rounded-xl border"
              >
                {sites.map((branch) => (
                  <FenceRow
                    key={branch.id}
                    branch={branch}
                    detail={branch.projectName ?? "Project removed"}
                    onEdit={
                      actions.update
                        ? () => {
                            setEditing({ kind: "project_site", branch });
                          }
                        : undefined
                    }
                    onRemove={
                      actions.delete
                        ? () => {
                            setRemoveError(undefined);
                            setRemoving(branch);
                          }
                        : undefined
                    }
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {editing == null ? null : (
        <BranchDialog
          kind={editing.kind}
          branch={editing.branch}
          showMap={showMap}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
      {members == null ? null : (
        <BranchMembersDialog
          branch={members}
          employees={data.employees}
          onClose={() => {
            setMembers(null);
          }}
        />
      )}
      <ConfirmDialog
        open={removing != null}
        title={`Remove ${removing?.name ?? ""}?`}
        description="Nobody will be able to check in inside this fence. Members linked to it are unlinked. Past check-ins keep their record."
        confirmLabel="Remove fence"
        error={removeError}
        pending={remove.isPending}
        onClose={() => {
          setRemoving(null);
        }}
        onConfirm={() => {
          if (removing != null) remove.mutate(removing.id);
        }}
      />
    </HrmsPage>
  );
}
