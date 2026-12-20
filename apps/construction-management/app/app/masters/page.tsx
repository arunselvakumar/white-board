import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@repo/ui/components/item";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { MastersBackupButton } from "@/app/app/masters/_components/backups/masters-backup-button";
import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { NoAccess } from "@/components/no-access";
import { MASTERS_GROUPS } from "@/lib/masters-nav";
import { openedGroups } from "@/lib/menu-access";

export const metadata: Metadata = { title: "Masters" };

/** The Company's lists the viewer's Role opens (ADR CM-0059). */
export default async function MastersPage() {
  const groups = openedGroups(await viewerMenuAccess(), MASTERS_GROUPS);
  if (groups.length === 0) return <NoAccess what="Masters" />;
  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          title="Masters"
          meta="Your Company's lists."
          actions={<MastersBackupButton />}
        />
        {groups.map((group) => (
          <section
            key={group.label}
            aria-label={group.label}
            className="space-y-3"
          >
            <h2 className="text-muted-foreground text-sm font-semibold">
              {group.label}
            </h2>
            <ItemGroup className="grid gap-3 sm:grid-cols-2">
              {group.sections.map((section) => (
                <div key={section.href} role="listitem" className="flex">
                  <Item
                    variant="outline"
                    className="w-full"
                    render={<Link href={section.href} />}
                  >
                    <ItemMedia variant="icon">
                      <section.icon />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{section.title}</ItemTitle>
                      <ItemDescription>{section.description}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <ChevronRight className="text-muted-foreground size-4" />
                    </ItemActions>
                  </Item>
                </div>
              ))}
            </ItemGroup>
          </section>
        ))}
      </div>
    </div>
  );
}
