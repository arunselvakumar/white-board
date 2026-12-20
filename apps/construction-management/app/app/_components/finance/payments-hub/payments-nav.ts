"use client";

import { useQuery } from "@tanstack/react-query";

import { canInFinance, financeAccessQuery } from "@/src/queries/finance-access";

import { PAYMENTS_TABS, paymentsPath } from "./payments-tabs";

/**
 * The Payments module's tabs as sidebar submenu links (ADR CM-0020). Access
 * loads only while `enabled` (the submenu is open); `null` until it does,
 * then the tabs whose menu the viewer may read (none when it fails).
 */
export function usePaymentsNavLinks(projectId: string, enabled: boolean) {
  const { data: access, isError } = useQuery({
    ...financeAccessQuery(projectId),
    enabled,
  });
  if (access == null) return isError ? [] : null;
  return PAYMENTS_TABS.filter((tab) =>
    tab.menus.some((menu) => canInFinance(access, menu, "read")),
  ).map((tab) => ({
    href: paymentsPath(projectId, tab.segment),
    label: tab.label,
  }));
}
