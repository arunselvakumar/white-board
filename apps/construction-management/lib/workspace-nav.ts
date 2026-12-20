import {
  Boxes,
  FileSpreadsheet,
  Scale,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

import { read, type MenuNeed } from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";

export type WorkspaceSection = {
  href: AppHref;
  label: string;
  icon: LucideIcon;
  needs: MenuNeed;
};

export type WorkspaceGroup = {
  label: string;
  sections: readonly WorkspaceSection[];
};

/**
 * The Workspace submenu, one group per cross-project module. HRMS is
 * under Human Resources (ADR CM-0034).
 */
export const WORKSPACE_GROUPS: readonly WorkspaceGroup[] = [
  {
    label: "Materials",
    sections: [
      {
        href: "/app/workspace/central-store",
        label: "Central Store",
        icon: Warehouse,
        needs: read("procurement.central_store"),
      },
      {
        href: "/app/workspace/central-inventory",
        label: "Central Inventory",
        icon: Boxes,
        needs: read("procurement.central_inventory"),
      },
    ],
  },
  {
    label: "Payments",
    sections: [
      {
        href: "/app/workspace/central-payment",
        label: "Central Payment",
        icon: Wallet,
        needs: read("finance.central_payment"),
      },
      {
        href: "/app/workspace/party-balance",
        label: "Party Balance",
        icon: Scale,
        // Party Balance reads Parties, the same rule as its API.
        needs: read("finance.parties"),
      },
    ],
  },
  {
    label: "Reports",
    sections: [
      {
        href: "/app/workspace/central-reports",
        label: "Central Reports",
        icon: FileSpreadsheet,
        needs: read("reporting.central_reports"),
      },
    ],
  },
];

/** The submenu entry a Workspace page belongs to. */
export function activeWorkspaceHref(pathname: string): AppHref | undefined {
  return WORKSPACE_GROUPS.flatMap((group) => group.sections).find(
    (section) =>
      pathname === section.href || pathname.startsWith(`${section.href}/`),
  )?.href;
}
