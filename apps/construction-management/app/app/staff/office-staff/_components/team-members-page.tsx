"use client";

import { MagnifyingGlassIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { useActiveCompany } from "@repo/auth/construction/react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  CircleDot,
  CircleX,
  Clock,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Search,
} from "lucide-react";
import Link from "next/link";
import { Suspense, useDeferredValue, useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button, buttonVariants } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EmptyState } from "@repo/ui/components/empty-state";
import { FilterTabs, type FilterTab } from "@repo/ui/components/filter-tabs";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { cn } from "@repo/ui/lib/utils";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FormAlert } from "@/components/auth/form-alert";
import type { RecordActions } from "@/lib/record-actions";
import { STAFF_PATH, staffCount, staffPath } from "@/lib/staff-nav";
import { QueryHttpError } from "@/src/queries/http";
import {
  TEAM_MEMBERS_KEY,
  removeTeamMember,
  resendTeamMemberInvite,
  teamMembersQuery,
  type TeamMember,
  type TeamMemberListFilter,
} from "@/src/queries/team-members";

import { MemberStatusBadge, STATUS_FILTERS } from "./member-status-badge";
import { ShareInviteDialog } from "./share-invite-dialog";
import { TeamMemberRowsSkeleton } from "./team-members-skeletons";

const STATUS_ICONS = {
  all: LayoutGrid,
  active: CircleDot,
  joining_pending: Clock,
  rejected: CircleX,
} satisfies Record<
  (typeof STATUS_FILTERS)[number]["value"],
  FilterTab<string>["icon"]
>;

const STATUS_TABS: FilterTab<TeamMemberListFilter["status"]>[] =
  STATUS_FILTERS.map((filter) => ({
    ...filter,
    icon: STATUS_ICONS[filter.value],
  }));

/**
 * The Staff page (ADR CM-0030): the Company's Team Members, with search,
 * status tabs, their Role and row actions.
 */
export function TeamMembersPage({
  actions,
}: {
  /** Each action shows only when the Role allows it. */
  actions: RecordActions;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TeamMemberListFilter["status"]>("all");
  const [cursor, setCursor] = useState<TeamMemberListFilter["cursor"]>(null);
  const deferredSearch = useDeferredValue(search);
  // Filter and page changes keep the old rows on screen, dimmed (ADR-0047).
  const [isPending, startTransition] = useTransition();

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          title="Office Staff"
          meta="Your team, how they sign in, and the Role that decides what each one may do."
          actions={
            actions.create ? (
              <Link href={`${STAFF_PATH}/new`} className={buttonVariants()}>
                <Plus />
                Add Staff
              </Link>
            ) : undefined
          }
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <InputGroup className="sm:max-w-xs">
            <InputGroupAddon>
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search Staff"
              placeholder="Search name, mobile or email"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                startTransition(() => {
                  setCursor(null);
                });
              }}
            />
          </InputGroup>
          <FilterTabs
            aria-label="Status"
            items={STATUS_TABS}
            value={status}
            onValueChange={(next) => {
              startTransition(() => {
                setStatus(next);
                setCursor(null);
              });
            }}
          />
        </div>
        <Suspense fallback={<TeamMemberRowsSkeleton />}>
          <TeamMemberRows
            actions={actions}
            filter={{ search: deferredSearch, status, cursor }}
            onPage={(next) => {
              startTransition(() => {
                setCursor(next);
              });
            }}
            className={cn(isPending && "opacity-60 transition-opacity")}
          />
        </Suspense>
      </div>
    </div>
  );
}

function roleLabel(member: TeamMember): string {
  if (member.isOwner) return "Owner";
  return member.role?.name ?? "No Role";
}

function contactLine(member: TeamMember): string {
  return [member.mobile, member.email].filter(Boolean).join(" · ");
}

/** A member's row menu, in order; inviting is adding, so it needs Create. */
function rowActions(member: TeamMember, actions: RecordActions) {
  return {
    share:
      actions.create &&
      member.status === "joining_pending" &&
      member.invitePath != null &&
      member.email != null,
    inviteAgain:
      actions.create && member.status === "rejected" && member.email != null,
    edit: actions.update,
    remove: actions.delete,
  };
}

function TeamMemberRowMenu({
  member,
  actions,
  onShare,
  onInviteAgain,
  onRemove,
}: {
  member: TeamMember;
  actions: RecordActions;
  onShare: () => void;
  onInviteAgain: () => void;
  onRemove: () => void;
}) {
  const items = rowActions(member, actions);
  // The Owner has no actions; a blank keeps the Role column lined up.
  if (member.isOwner || !Object.values(items).some(Boolean))
    return <span aria-hidden="true" className="size-8 shrink-0" />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Actions for ${member.name}`}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.share && (
          <DropdownMenuItem onClick={onShare}>
            Share invite link
          </DropdownMenuItem>
        )}
        {items.inviteAgain && (
          <DropdownMenuItem onClick={onInviteAgain}>
            Invite again
          </DropdownMenuItem>
        )}
        {items.edit && (
          <DropdownMenuItem render={<Link href={staffPath(member.id)} />}>
            Edit
          </DropdownMenuItem>
        )}
        {items.remove && (
          <DropdownMenuItem variant="destructive" onClick={onRemove}>
            Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TeamMemberRows({
  actions,
  filter,
  onPage,
  className,
}: {
  actions: RecordActions;
  filter: TeamMemberListFilter;
  onPage: (cursor: TeamMemberListFilter["cursor"]) => void;
  className?: string;
}) {
  const { data } = useSuspenseQuery(teamMembersQuery(filter));
  const { company } = useActiveCompany();
  const queryClient = useQueryClient();
  const [sharing, setSharing] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: TEAM_MEMBERS_KEY });
  const removal = useMutation({
    mutationFn: removeTeamMember,
    onSuccess: async () => {
      setRemoving(null);
      await refresh();
    },
  });
  const resend = useMutation({
    mutationFn: resendTeamMemberInvite,
    onSuccess: async (member) => {
      await refresh();
      setSharing(member);
    },
  });
  const failure = removal.error ?? resend.error;

  const filtered = filter.search.trim().length > 0 || filter.status !== "all";
  if (data.items.length === 0)
    return (
      <EmptyState
        icon={filtered ? MagnifyingGlassIcon : UsersThreeIcon}
        tone={filtered ? "neutral" : "violet"}
        title={filtered ? "No Staff match" : "No Staff yet"}
        description={
          filtered
            ? "Try another name or status."
            : actions.create
              ? "Add your office staff, store keepers and accountants. Invite them by email, or set a password so they sign in with their mobile."
              : undefined
        }
        className="bg-card border"
        actions={
          filtered || !actions.create ? undefined : (
            <Link href={`${STAFF_PATH}/new`} className={buttonVariants()}>
              <Plus />
              Add Staff
            </Link>
          )
        }
      />
    );

  return (
    <div className={cn("space-y-3", className)}>
      <p className="text-muted-foreground text-sm">{staffCount(data.total)}</p>
      <div className="bg-card rounded-lg border">
        <div
          aria-hidden="true"
          className="text-muted-foreground bg-muted/40 hidden items-center gap-4 rounded-t-lg border-b px-4 py-2 text-xs font-medium sm:flex"
        >
          <span className="flex-1">Staff</span>
          <span className="w-40">Role</span>
          <span className="w-8" />
        </div>
        <ul aria-label="Staff" className="divide-border divide-y">
          {data.items.map((member) => (
            <li key={member.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={staffPath(member.id)}
                    className="truncate font-semibold hover:underline"
                  >
                    {member.name}
                  </Link>
                  <MemberStatusBadge status={member.status} />
                  {member.memberType === "hrms" && (
                    <Badge variant="outline">HRMS</Badge>
                  )}
                  {member.isOwner && <Badge variant="outline">Owner</Badge>}
                </div>
                <p className="text-muted-foreground truncate text-sm">
                  {contactLine(member) || "No contact"}
                </p>
                {/* On a phone the Role sits under the details. */}
                <p className="truncate text-sm sm:hidden">
                  <span className="text-muted-foreground">Role: </span>
                  {roleLabel(member)}
                </p>
              </div>
              <p className="hidden w-40 shrink-0 truncate text-sm sm:block">
                {roleLabel(member)}
              </p>
              <TeamMemberRowMenu
                member={member}
                actions={actions}
                onShare={() => {
                  setSharing(member);
                }}
                onInviteAgain={() => {
                  resend.mutate(member.id);
                }}
                onRemove={() => {
                  setRemoving(member);
                }}
              />
            </li>
          ))}
        </ul>
      </div>
      <FormAlert
        message={
          failure instanceof QueryHttpError
            ? failure.message
            : failure == null
              ? undefined
              : "Something went wrong. Please try again."
        }
      />
      {(data.prevCursor != null || data.nextCursor != null) && (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={data.prevCursor == null}
            onClick={() => {
              if (data.prevCursor != null) onPage({ before: data.prevCursor });
            }}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.nextCursor == null}
            onClick={() => {
              if (data.nextCursor != null) onPage({ after: data.nextCursor });
            }}
          >
            Next
          </Button>
        </div>
      )}
      {sharing?.invitePath != null && sharing.email != null && (
        <ShareInviteDialog
          open
          onOpenChange={(open) => {
            if (!open) setSharing(null);
          }}
          memberName={sharing.name}
          companyName={company?.name ?? "our Company"}
          email={sharing.email}
          invitePath={sharing.invitePath}
        />
      )}
      <AlertDialog
        open={removing != null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.status === "active"
                ? "They lose access to this Company straight away. Their name stays on entries they made."
                : "Their invitation is cancelled."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={removal.isPending}
              onClick={() => {
                if (removing != null) removal.mutate(removing.id);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
