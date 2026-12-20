import { hrmsSections } from "@/lib/hrms-nav";
import type { MenuAccess } from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";
import { APP_HOME } from "@/lib/safe-redirect";

import { mainMenuAreas } from "./main-menu-areas";

/** Where a User whose Role opens nothing lands: it says whom to ask. */
export const NO_ACCESS_PATH = "/app/no-access";

/**
 * Where a signed-in Team Member lands (ADR CM-0059): an HRMS Team Member,
 * who has no Projects, on HRMS; everyone else on the Projects home. A
 * Role that does not open that page lands on the first one in its menu.
 */
export function homePathFor({
  access,
  memberType,
}: {
  access: MenuAccess;
  memberType: "normal" | "hrms" | null;
}): AppHref {
  const hrms =
    memberType === "hrms" ? hrmsSections(access)[0]?.href : undefined;
  if (hrms != null) return hrms;
  const areas = mainMenuAreas(access);
  if (areas.some((area) => area.href === APP_HOME)) return APP_HOME;
  return areas[0]?.first ?? NO_ACCESS_PATH;
}
