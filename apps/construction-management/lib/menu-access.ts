import type {
  Flag,
  MenuKey,
  PermissionGrants,
} from "@/src/shared-kernel/access";

/**
 * What the viewer's Role grants, as the menus read it (ADR CM-0059). Plain
 * data, so the server can hand it to the sidebar. Only a hint: every page
 * and route checks again.
 */
export type MenuAccess = {
  /** The Owner opens everything. */
  owner: boolean;
  grants: PermissionGrants;
};

/**
 * What a menu entry needs before it shows: a flag on a Permission Matrix
 * menu, any or all of several, or being the Owner. It is the same check the
 * entry's page (or its first read) makes.
 */
export type MenuNeed =
  | "owner"
  | readonly [MenuKey, Flag]
  | { any: readonly MenuNeed[] }
  | { all: readonly MenuNeed[] };

export const NO_MENU_ACCESS: MenuAccess = { owner: false, grants: {} };
export const OWNER_MENU_ACCESS: MenuAccess = { owner: true, grants: {} };

/** Read on one menu, what most entries need. */
export function read(menu: MenuKey): MenuNeed {
  return [menu, "read"];
}

/** Whether the viewer may open an entry. */
export function opens(access: MenuAccess, need: MenuNeed): boolean {
  if (access.owner) return true;
  if (need === "owner") return false;
  if ("any" in need) return need.any.some((item) => opens(access, item));
  if ("all" in need) return need.all.every((item) => opens(access, item));
  const [menu, flag] = need;
  return access.grants[menu]?.includes(flag) === true;
}

/** The entries of a list the viewer may open, in order. */
export function opened<E extends { needs: MenuNeed }>(
  access: MenuAccess,
  entries: readonly E[],
): E[] {
  return entries.filter((entry) => opens(access, entry.needs));
}

/** Groups narrowed to the entries the viewer may open; an empty group goes. */
export function openedGroups<
  G extends { sections: readonly { needs: MenuNeed }[] },
>(access: MenuAccess, groups: readonly G[]): G[] {
  return groups.flatMap((group) => {
    const sections = opened(access, group.sections);
    return sections.length === 0 ? [] : [{ ...group, sections }];
  });
}
