"use client";

import { useQuery } from "@tanstack/react-query";

import { canInSales, salesAccessQuery } from "@/src/queries/sales-access";

import { INQUIRY_TABS, inquiryModulePath } from "./inquiry-tabs";

/**
 * The Inquiries module's tabs as sidebar submenu links (ADR CM-0020).
 * Access loads only while `enabled` (the submenu is open); `null` until it
 * does, then the tabs when the viewer may read inquiries.
 */
export function useInquiryNavLinks(projectId: string, enabled: boolean) {
  const { data: access, isError } = useQuery({
    ...salesAccessQuery(projectId),
    enabled,
  });
  if (access == null) return isError ? [] : null;
  if (!canInSales(access, "sales.inquiries", "read")) return [];
  return INQUIRY_TABS.map((tab) => ({
    href: inquiryModulePath(projectId, tab.segment),
    label: tab.label,
  }));
}
