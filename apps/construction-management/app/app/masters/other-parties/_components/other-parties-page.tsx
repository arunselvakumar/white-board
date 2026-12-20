"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import {
  AddressBookIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react/ssr";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import {
  Suspense,
  useDeferredValue,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { formatMobile } from "@repo/auth/construction/react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";

import { cn } from "@repo/ui/lib/utils";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { FormAlert } from "@/components/auth/form-alert";
import { namesText } from "@/app/app/masters/_components/parties/parties-page";
import type { RecordActions } from "@/lib/record-actions";
import { fieldForCode } from "@/lib/server-errors";
import {
  otherPartiesQuery,
  useDeleteOtherParty,
  type OtherParty,
  type OtherPartyListFilter,
} from "@/src/queries/finance-other-parties";

import {
  OTHER_PARTIES_PATH,
  otherPartyEditPath,
} from "./other-party-form-schema";
import {
  OTHER_PARTY_COLUMNS,
  OtherPartyRowsSkeleton,
} from "./other-parties-skeletons";

/**
 * Parties that are not Contractors, Suppliers, Employees or Vendors — landlords,
 * consultants, buyers of scrap (ADR CM-0017 §11). Search, newest first in
 * pages, with edit and delete as the Role allows.
 */
export function OtherPartiesPage({ actions }: { actions: RecordActions }) {
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<OtherPartyListFilter["cursor"]>(null);
  const deferredSearch = useDeferredValue(search);
  const [paging, startPaging] = useTransition();

  const addLink = actions.create ? (
    <Link href={`${OTHER_PARTIES_PATH}/new`} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      Add Other Party
    </Link>
  ) : undefined;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          back={{ label: "Masters", href: "/app/masters" }}
          title="Other Parties"
          meta="Parties you bill or pay that are not Contractors, Suppliers, Employees or Vendors."
          actions={addLink}
        />
        <InputGroup className="sm:max-w-xs">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search Other Parties"
            placeholder="Search name, email, GSTIN or mobile"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCursor(null);
            }}
          />
        </InputGroup>
        <div className={cn(paging && "opacity-60 transition-opacity")}>
          <Suspense fallback={<OtherPartyRowsSkeleton />}>
            <OtherPartyRows
              actions={actions}
              filter={{ search: deferredSearch, cursor }}
              onPage={(next) => {
                startPaging(() => {
                  setCursor(next);
                });
              }}
              addLink={addLink}
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

function contactText(party: OtherParty): string {
  const mobile = party.mobile == null ? null : formatMobile(party.mobile);
  return [mobile, party.email].filter(Boolean).join(" · ") || "—";
}

/** Edit and Delete, as the Role allows; nothing when it allows neither. */
function OtherPartyRowActions({
  party,
  actions,
  onDelete,
  className,
}: {
  party: OtherParty;
  actions: RecordActions;
  onDelete: (party: OtherParty) => void;
  className?: string;
}) {
  if (!actions.update && !actions.delete) return null;
  return (
    <div className={cn("flex justify-end gap-1", className)}>
      {actions.update ? (
        <Link
          href={otherPartyEditPath(party.id)}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
          aria-label={`Edit ${party.name}`}
        >
          Edit
        </Link>
      ) : null}
      {actions.delete ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive"
          aria-label={`Delete ${party.name}`}
          onClick={() => {
            onDelete(party);
          }}
        >
          Delete
        </Button>
      ) : null}
    </div>
  );
}

function OtherPartyRows({
  actions,
  filter,
  onPage,
  addLink,
}: {
  actions: RecordActions;
  filter: OtherPartyListFilter;
  onPage: (cursor: OtherPartyListFilter["cursor"]) => void;
  /** Absent when the viewer may not add. */
  addLink: ReactNode;
}) {
  const { data } = useSuspenseQuery(otherPartiesQuery(filter));
  const remove = useDeleteOtherParty();
  // Kept after the dialog closes so its text stays while it animates out.
  const [pending, setPending] = useState<OtherParty | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const filtered = filter.search.trim().length > 0;
  if (data.items.length === 0)
    return (
      <EmptyState
        icon={filtered ? MagnifyingGlassIcon : AddressBookIcon}
        tone={filtered ? "neutral" : "violet"}
        title={filtered ? "No Other Parties match" : "No Other Parties yet"}
        description={
          filtered
            ? "Try another name, GSTIN or mobile."
            : actions.create
              ? "Add the landlords, consultants and buyers you bill or pay, with the Projects they work on."
              : undefined
        }
        className="bg-card border"
        actions={filtered ? undefined : addLink}
      />
    );

  const hasActions = actions.update || actions.delete;
  const columns = hasActions
    ? OTHER_PARTY_COLUMNS
    : OTHER_PARTY_COLUMNS.filter((column) => column.kind !== "actions");
  const ask = (party: OtherParty) => {
    setError(undefined);
    setPending(party);
    setConfirming(true);
  };

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        {data.total} {data.total === 1 ? "Other Party" : "Other Parties"}
      </p>
      <FormAlert message={confirming ? undefined : error} />
      <div className="bg-card hidden rounded-lg border md:block">
        <Table aria-label="Other Parties">
          <TableHeader>
            <TableRow>
              {columns.map((column, index) => (
                <TableHead key={index} className={column.className}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((party) => (
              <TableRow key={party.id}>
                <TableCell className="font-medium">
                  <Link
                    href={otherPartyEditPath(party.id)}
                    className="hover:underline"
                  >
                    {party.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground max-w-56 truncate">
                  {contactText(party)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {party.gstin ?? party.stateName ?? "—"}
                </TableCell>
                <TableCell
                  className="text-muted-foreground max-w-48 truncate"
                  title={party.projects.map((item) => item.name).join(", ")}
                >
                  {namesText(party.projects)}
                </TableCell>
                {hasActions ? (
                  <TableCell>
                    <OtherPartyRowActions
                      party={party}
                      actions={actions}
                      onDelete={ask}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul aria-label="Other Parties" className="space-y-2 md:hidden">
        {data.items.map((party) => (
          <li key={party.id} className="bg-card rounded-lg border p-3">
            <div className="min-w-0">
              <Link
                href={otherPartyEditPath(party.id)}
                className="block truncate font-medium hover:underline"
              >
                {party.name}
              </Link>
              <p className="text-muted-foreground truncate text-xs">
                {contactText(party)}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {namesText(party.projects)}
                {party.gstin != null && ` · ${party.gstin}`}
              </p>
            </div>
            <OtherPartyRowActions
              party={party}
              actions={actions}
              onDelete={ask}
              className="mt-2"
            />
          </li>
        ))}
      </ul>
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
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pending?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              An Other Party with invoices, payments or an opening balance
              cannot be deleted. Paid To labels on Transactions and vouchers
              keep its name.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormAlert message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (pending == null) return;
                remove.mutate(pending, {
                  onSuccess: () => {
                    setConfirming(false);
                  },
                  onError: (failure) => {
                    setError(fieldForCode(failure, {}).message);
                  },
                });
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
