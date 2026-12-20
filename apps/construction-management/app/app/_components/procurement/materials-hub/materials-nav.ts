"use client";

import { useQuery } from "@tanstack/react-query";

import {
  canIn,
  procurementAccessQuery,
} from "@/src/queries/procurement-access";

import { MATERIALS_TABS, materialsPath } from "./materials-tabs";

/**
 * The Materials module's tabs as sidebar submenu links (ADR CM-0020).
 * Access loads only while `enabled` (the submenu is open); `null` until it
 * does, then the tabs whose menu the viewer may read (none when it fails).
 */
export function useMaterialsNavLinks(projectId: string, enabled: boolean) {
  const { data: access, isError } = useQuery({
    ...procurementAccessQuery(projectId),
    enabled,
  });
  if (access == null) return isError ? [] : null;
  return MATERIALS_TABS.filter((tab) => canIn(access, tab.menu, "read")).map(
    (tab) => ({
      href: materialsPath(projectId, tab.segment),
      label: tab.label,
    }),
  );
}
