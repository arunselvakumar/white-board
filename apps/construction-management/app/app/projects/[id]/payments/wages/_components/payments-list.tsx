"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Banknote,
  FileText,
  HandCoins,
  Handshake,
  LayoutGrid,
  Shovel,
} from "lucide-react";
import { MagnifyingGlassIcon, WalletIcon } from "@phosphor-icons/react/ssr";
import { Suspense, useState, useTransition } from "react";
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
import { EmptyState } from "@repo/ui/components/empty-state";
import { FilterTabs, type FilterTab } from "@repo/ui/components/filter-tabs";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { cn } from "@repo/ui/lib/utils";

import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import {
  paymentsQuery,
  useCancelPayment,
  type PaymentListFilter,
  type WagePayment,
} from "@/src/queries/payments";

import {
  formatDate,
  money,
} from "@/app/app/_components/payments/payment-format";
import type { WagesAccess } from "./payments-page";
import { PAYMENT_COLUMNS, PaymentRowsSkeleton } from "./payments-skeletons";

const TYPES: FilterTab<"all" | "employee" | "vendor">[] = [
  { value: "all", label: "All", icon: LayoutGrid },
  { value: "employee", label: "Employee", icon: Shovel },
  { value: "vendor", label: "Vendor", icon: Handshake },
];

const KINDS: FilterTab<"all" | "payment" | "advance">[] = [
  { value: "all", label: "All", icon: LayoutGrid },
  { value: "payment", label: "Payments", icon: Banknote },
  { value: "advance", label: "Advances", icon: HandCoins },
];

/** Recorded payments of a Project with filters, and cancel as the Role allows. */
export function PaymentsList({
  projectId,
  access,
}: {
  projectId: string;
  access: WagesAccess;
}) {
  const [filter, setFilter] = useState<PaymentListFilter>({
    projectId,
    partyType: null,
    kind: null,
    from: "",
    to: "",
    cursor: null,
  });
  const [updating, startTransition] = useTransition();
  const change = (next: Partial<PaymentListFilter>) => {
    startTransition(() => {
      setFilter((current) => ({ ...current, ...next, cursor: null }));
    });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <FilterTabs
          aria-label="Party type"
          items={TYPES}
          value={filter.partyType ?? "all"}
          onValueChange={(next) => {
            change({ partyType: next === "all" ? null : next });
          }}
        />
        <FilterTabs
          aria-label="Kind"
          items={KINDS}
          value={filter.kind ?? "all"}
          onValueChange={(next) => {
            change({ kind: next === "all" ? null : next });
          }}
        />
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="payments-from" className="text-xs">
              From
            </Label>
            <Input
              id="payments-from"
              type="date"
              className="w-40"
              value={filter.from}
              onChange={(event) => {
                change({ from: event.target.value });
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="payments-to" className="text-xs">
              To
            </Label>
            <Input
              id="payments-to"
              type="date"
              className="w-40"
              value={filter.to}
              onChange={(event) => {
                change({ to: event.target.value });
              }}
            />
          </div>
        </div>
      </div>
      <div className={cn(updating && "opacity-60 transition-opacity")}>
        <Suspense fallback={<PaymentRowsSkeleton />}>
          <PaymentRows
            access={access}
            filter={filter}
            onPage={(cursor) => {
              startTransition(() => {
                setFilter((current) => ({ ...current, cursor }));
              });
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}

function ReceiptLink({ payment }: { payment: WagePayment }) {
  if (payment.receiptUrl == null) return null;
  return (
    <a
      href={payment.receiptUrl}
      target="_blank"
      rel="noreferrer"
      aria-label={`Receipt for ${payment.partyName}`}
      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
    >
      <FileText aria-hidden="true" className="size-3.5" />
      Receipt
    </a>
  );
}

function modeText(payment: WagePayment): string {
  const mode = payment.mode === "bank" ? "Bank" : "Cash";
  return payment.reference == null ? mode : `${mode} · ${payment.reference}`;
}

function PaymentRows({
  access,
  filter,
  onPage,
}: {
  access: WagesAccess;
  filter: PaymentListFilter;
  onPage: (cursor: PaymentListFilter["cursor"]) => void;
}) {
  const { data } = useSuspenseQuery(paymentsQuery(filter));
  const cancel = useCancelPayment();
  const [pending, setPending] = useState<WagePayment | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const filtered =
    filter.partyType != null ||
    filter.kind != null ||
    filter.from !== "" ||
    filter.to !== "";
  if (data.items.length === 0)
    return (
      <EmptyState
        className="bg-card border"
        icon={filtered ? MagnifyingGlassIcon : WalletIcon}
        tone={filtered ? "neutral" : "green"}
        title={filtered ? "No payments match" : "No payments yet"}
        description={
          filtered
            ? "Try another type, kind or date range."
            : access.employee.pay || access.vendor.pay
              ? "Pay an Employee or a Vendor from the Employee or Vendor tab; their payments list here."
              : "Payments to Employees and Vendors list here."
        }
      />
    );

  const ask = (payment: WagePayment) => {
    setError(undefined);
    setPending(payment);
    setConfirming(true);
  };

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        {data.total} {data.total === 1 ? "payment" : "payments"}
        {data.totalAmount != null && ` · ${money(data.totalAmount)}`}
      </p>
      <FormAlert message={error} />
      <div className="bg-card hidden rounded-lg border md:block">
        <Table aria-label="Payments">
          <TableHeader>
            <TableRow>
              {PAYMENT_COLUMNS.map((column, index) => (
                <TableHead key={index} className={column.className}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDate(payment.paymentDate)}
                </TableCell>
                <TableCell>
                  <p className="font-medium">{payment.partyName}</p>
                  <p className="text-muted-foreground text-xs">
                    {payment.partyType === "employee" ? "Employee" : "Vendor"}
                    {payment.remarks != null && ` · ${payment.remarks}`}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      payment.kind === "advance" ? "outline" : "secondary"
                    }
                  >
                    {payment.kind === "advance" ? "Advance" : "Payment"}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {modeText(payment)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {payment.account?.name ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {payment.paidBy?.name ?? "—"}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {money(payment.amount)}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    <ReceiptLink payment={payment} />
                    {access[payment.partyType].cancel ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        aria-label={`Cancel payment to ${payment.partyName}`}
                        onClick={() => {
                          ask(payment);
                        }}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul aria-label="Payments" className="space-y-2 md:hidden">
        {data.items.map((payment) => (
          <li key={payment.id} className="bg-card rounded-lg border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{payment.partyName}</p>
                <p className="text-muted-foreground text-xs">
                  {formatDate(payment.paymentDate)} · {modeText(payment)}
                </p>
                {payment.account != null && (
                  <p className="text-muted-foreground truncate text-xs">
                    From {payment.account.name}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="font-semibold tabular-nums">
                  {money(payment.amount)}
                </p>
                <Badge
                  variant={payment.kind === "advance" ? "outline" : "secondary"}
                >
                  {payment.kind === "advance" ? "Advance" : "Payment"}
                </Badge>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-end gap-3">
              <ReceiptLink payment={payment} />
              {access[payment.partyType].cancel ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  aria-label={`Cancel payment to ${payment.partyName}`}
                  onClick={() => {
                    ask(payment);
                  }}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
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
            Newer
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.nextCursor == null}
            onClick={() => {
              if (data.nextCursor != null) onPage({ after: data.nextCursor });
            }}
          >
            Older
          </Button>
        </div>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cancel the {pending?.kind === "advance" ? "advance" : "payment"}{" "}
              to {pending?.partyName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.amount != null &&
                `${money(pending.amount)} goes back onto their balance${pending.account == null ? "" : ` and into ${pending.account.name}`}. `}
              The payment stays in the history as cancelled. To correct it,
              cancel and record it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={cancel.isPending}
              onClick={() => {
                if (pending == null) return;
                cancel.mutate(
                  { id: pending.id, expectedUpdatedAt: pending.updatedAt },
                  {
                    onSuccess: () => {
                      setConfirming(false);
                    },
                    onError: (failure) => {
                      setConfirming(false);
                      setError(fieldForCode(failure, {}).message);
                    },
                  },
                );
              }}
            >
              {cancel.isPending ? "Cancelling…" : "Cancel payment"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
