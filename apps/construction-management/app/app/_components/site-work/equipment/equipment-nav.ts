"use client";

import { useQuery } from "@tanstack/react-query";

import {
  canInSiteWork,
  siteWorkAccessQuery,
} from "@/src/queries/site-work-access";

import { EQUIPMENT_TABS, equipmentModulePath } from "./equipment-tabs";

/**
 * The Equipment module's tabs as sidebar submenu links (ADR CM-0020).
 * Access loads only while `enabled` (the submenu is open); `null` until it
 * does, then the tabs whose menus the viewer may read (none when it fails).
 */
export function useEquipmentNavLinks(projectId: string, enabled: boolean) {
  const { data: access, isError } = useQuery({
    ...siteWorkAccessQuery(projectId),
    enabled,
  });
  if (access == null) return isError ? [] : null;
  return EQUIPMENT_TABS.filter((tab) =>
    tab.menus.some((menu) => canInSiteWork(access, menu, "read")),
  ).map((tab) => ({
    href: equipmentModulePath(projectId, tab.segment),
    label: tab.label,
  }));
}
