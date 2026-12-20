"use client";

import { Handshake, ReceiptIndianRupee, Shovel } from "lucide-react";
import { Suspense, useState, useTransition } from "react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import type {
  BalancePeriod,
  PartyBalanceRow,
  PaymentPartyType,
} from "@/src/queries/balances";

import { BalancesTable } from "./balances-table";
import { PayDialog, type PayTarget } from "./pay-dialog";
import {
  localToday,
  rangeOf,
} from "@/app/app/_components/payments/payment-format";
import { PaymentsList } from "./payments-list";
import { PeriodSwitcher } from "./period-switcher";
import { StatementSheet, type StatementTarget } from "./statement-sheet";
import { BalancesSkeleton } from "./payments-skeletons";

/** Paying, and cancelling a payment, by who is paid: each has its own menu. */
export type WagesAccess = Record<
  PaymentPartyType,
  { pay: boolean; cancel: boolean }
>;

export type PaymentsTab = "employee" | "vendor" | "payments";

/**
 * A Project's Payments: Employee and Vendor balances for a period with Pay
 * and the statement, and the list of recorded payments. Pay and Cancel show
 * only when the Role allows them.
 */
export function PaymentsPage({
  projectId,
  access,
  initialTab = "employee",
  today,
}: {
  projectId: string;
  access: WagesAccess;
  initialTab?: PaymentsTab;
  /** Defaults to today on this device. */
  today?: string;
}) {
  const [period, setPeriod] = useState<BalancePeriod>(() => ({
    kind: "monthly",
    anchor: today ?? localToday(),
  }));
  // Keep the old balances on screen, dimmed, while another period loads.
  const [updating, startTransition] = useTransition();
  return (
    <Tabs defaultValue={initialTab} className="gap-4">
      <TabsList>
        <TabsTrigger value="employee">
          <Shovel aria-hidden="true" />
          Employee
        </TabsTrigger>
        <TabsTrigger value="vendor">
          <Handshake aria-hidden="true" />
          Vendor
        </TabsTrigger>
        <TabsTrigger value="payments">
          <ReceiptIndianRupee aria-hidden="true" />
          Payments
        </TabsTrigger>
      </TabsList>
      {(["employee", "vendor"] as const).map((partyType) => (
        <TabsContent key={partyType} value={partyType} className="space-y-4">
          <BalancesPanel
            projectId={projectId}
            access={access[partyType]}
            partyType={partyType}
            period={period}
            onPeriod={(next) => {
              startTransition(() => {
                setPeriod(next);
              });
            }}
            updating={updating}
            today={today}
          />
        </TabsContent>
      ))}
      <TabsContent value="payments">
        <PaymentsList projectId={projectId} access={access} />
      </TabsContent>
    </Tabs>
  );
}

function BalancesPanel({
  projectId,
  access,
  partyType,
  period,
  onPeriod,
  updating,
  today,
}: {
  projectId: string;
  access: WagesAccess[PaymentPartyType];
  partyType: PaymentPartyType;
  period: BalancePeriod;
  onPeriod: (next: BalancePeriod) => void;
  updating: boolean;
  today?: string;
}) {
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [statement, setStatement] = useState<StatementTarget | null>(null);
  const toTarget = (row: PartyBalanceRow) => ({
    id: row.partyId,
    name: row.name,
    finalAmount: row.finalAmount,
  });
  return (
    <>
      <PeriodSwitcher value={period} onChange={onPeriod} />
      <div className={cn(updating && "opacity-60 transition-opacity")}>
        <Suspense
          fallback={
            <BalancesSkeleton
              noun={partyType === "employee" ? "Employees" : "Vendors"}
            />
          }
        >
          <BalancesTable
            projectId={projectId}
            partyType={partyType}
            period={period}
            onPay={
              access.pay
                ? (row) => {
                    setPaying(toTarget(row));
                  }
                : undefined
            }
            onStatement={(row) => {
              setStatement(toTarget(row));
            }}
          />
        </Suspense>
      </div>
      <PayDialog
        projectId={projectId}
        partyType={partyType}
        party={paying}
        today={today}
        onOpenChange={(open) => {
          if (!open) setPaying(null);
        }}
      />
      <StatementSheet
        projectId={projectId}
        partyType={partyType}
        party={statement}
        range={rangeOf(period)}
        canCancel={access.cancel}
        onOpenChange={(open) => {
          if (!open) setStatement(null);
        }}
      />
    </>
  );
}
