import type { Metadata } from "next";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { WorkspaceIndex } from "@/app/app/workspace/_components/workspace-index";
import { openedGroups } from "@/lib/menu-access";
import { WORKSPACE_GROUPS } from "@/lib/workspace-nav";

export const metadata: Metadata = { title: "Workspace" };

/** The Workspace index, with the tiles the viewer may read. */
export default async function WorkspacePage() {
  const open = new Set<string>(
    openedGroups(await viewerMenuAccess(), WORKSPACE_GROUPS).flatMap((group) =>
      group.sections.map((section) => section.href),
    ),
  );
  return (
    <WorkspaceIndex
      centralStore={open.has("/app/workspace/central-store")}
      centralInventory={open.has("/app/workspace/central-inventory")}
      centralPayment={open.has("/app/workspace/central-payment")}
      partyBalance={open.has("/app/workspace/party-balance")}
      centralReports={open.has("/app/workspace/central-reports")}
    />
  );
}
