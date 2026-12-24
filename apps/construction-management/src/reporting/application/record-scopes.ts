import {
  can,
  menuByKey,
  type MemberAccess,
  type MenuKey,
} from "@/src/shared-kernel/access";

import { isProjectKind, RECORD_KINDS } from "../domain/record-changes";
import type { RecordChangeScope } from "./feed-ports";

/** The menus whose View shows a kind of record; null: the Owner only. */
function menusOf(kind: string): MenuKey[] | null {
  const known = RECORD_KINDS[kind];
  if (known?.menu == null) return null;
  return known.and == null ? [known.menu] : [known.menu, known.and];
}

function isProjectMenu(menu: MenuKey): boolean {
  return menuByKey(menu)?.projectScoped === true;
}

/** Without View all on a menu that has it, a member sees their own only. */
function seesAll(access: MemberAccess, menu: MenuKey): boolean {
  return (
    menuByKey(menu)?.letters.includes("V") !== true ||
    can(access, menu, "view_all")
  );
}

/** Whether View on its menu shows the viewer this kind of record at all. */
export function canSeeKind(access: MemberAccess, kind: string): boolean {
  if (access.role === "owner") return true;
  return menusOf(kind)?.every((menu) => can(access, menu, "read")) === true;
}

/**
 * Which recorded changes a viewer sees (ADR CM-0082 §3), as filters that are
 * joined with "or": the Owner every one; a Member those of the kinds of
 * record they hold View on, a Project's only on their own Projects, and
 * without View all only what they did themselves. A kind of record that no
 * menu shows, or that is not listed yet, is the Owner's alone.
 */
export function recordScopes(
  access: MemberAccess,
  wanted: {
    /** Null for every kind. */
    recordKinds: readonly string[] | null;
    /** The Projects the viewer may open; null for every one (the Owner). */
    visibleProjectIds: readonly string[] | null;
    /** Only this Project. */
    projectId: string | null;
  },
): RecordChangeScope[] {
  const { recordKinds, visibleProjectIds: visible, projectId } = wanted;
  if (access.role === "owner")
    return [
      {
        recordKinds,
        projectIds: projectId == null ? null : [projectId],
        by: null,
      },
    ];
  if (projectId != null && visible?.includes(projectId) === false) return [];

  const scopes = new Map<
    string,
    RecordChangeScope & { recordKinds: string[] }
  >();
  for (const kind of recordKinds ?? Object.keys(RECORD_KINDS)) {
    const menus = menusOf(kind);
    if (menus == null || !canSeeKind(access, kind)) continue;
    const projectIds =
      projectId != null
        ? [projectId]
        : menus.some(isProjectMenu)
          ? (visible ?? null)
          : null;
    if (projectIds?.length === 0) continue;
    const by = menus.every((menu) => seesAll(access, menu))
      ? null
      : access.userId;
    const key = `${projectIds == null ? "company" : "projects"}:${by ?? ""}`;
    const scope = scopes.get(key);
    if (scope == null) scopes.set(key, { recordKinds: [kind], projectIds, by });
    else scope.recordKinds.push(kind);
  }
  return [...scopes.values()];
}

/** The kinds a Project's own Activity shows, of `recordKinds` or of all. */
export function projectKinds(recordKinds: readonly string[] | null): string[] {
  return (recordKinds ?? Object.keys(RECORD_KINDS)).filter(isProjectKind);
}
