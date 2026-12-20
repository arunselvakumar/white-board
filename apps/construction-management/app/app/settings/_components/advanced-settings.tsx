import { ChevronRight } from "lucide-react";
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

import { useMenuAccess } from "@/app/app/_components/app-shell/menu-access-context";
import { opened } from "@/lib/menu-access";
import { SETTINGS_SECTIONS } from "@/lib/settings-nav";

/** A card per Company rule the viewer's Role opens, below the Company profile. */
export function AdvancedSettings() {
  const sections = opened(useMenuAccess(), SETTINGS_SECTIONS);
  if (sections.length === 0) return null;
  return (
    <section
      aria-labelledby="advanced-settings-heading"
      className="space-y-3 border-t pt-8"
    >
      <div>
        <h2 id="advanced-settings-heading" className="text-base font-semibold">
          Advanced Settings
        </h2>
        <p className="text-muted-foreground text-sm">
          Rules that apply across your Company.
        </p>
      </div>
      <ItemGroup className="grid gap-3 sm:grid-cols-2">
        {sections.map((section) => (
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
  );
}
