import { useSyncExternalStore } from "react";

/*
 * What Role Management shows open, kept in memory while the app is open, so
 * a Role's page and back finds the list as it was (ADR CM-0069).
 */

/** The key of the Roles under no Department. */
export const NO_DEPARTMENT_KEY = "none";

type RolesView = {
  /** Department ids, or `NO_DEPARTMENT_KEY`. */
  open: ReadonlySet<string>;
  /** The Role added last, marked New on the list. */
  addedRoleId: string | null;
};

const CLOSED: RolesView = { open: new Set(), addedRoleId: null };

let view = CLOSED;
let scrollToRoleId: string | null = null;
const listeners = new Set<() => void>();

function set(next: RolesView) {
  view = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRolesView(): RolesView {
  return useSyncExternalStore(
    subscribe,
    () => view,
    () => CLOSED,
  );
}

export function setOpenDepartments(open: Iterable<string>) {
  set({ ...view, open: new Set(open) });
}

export function setDepartmentOpen(key: string, open: boolean) {
  const next = new Set(view.open);
  if (open) next.add(key);
  else next.delete(key);
  setOpenDepartments(next);
}

type SavedRole = { id: string; department: { id: string } | null };

/** Opens the saved Role's Department, for the list the form returns to. */
export function showSavedRole(role: SavedRole, added: boolean) {
  setDepartmentOpen(role.department?.id ?? NO_DEPARTMENT_KEY, true);
  if (added) set({ ...view, addedRoleId: role.id });
  scrollToRoleId = role.id;
}

/** True once for the Role just saved: its row scrolls into view. */
export function takeScrollTo(roleId: string): boolean {
  if (scrollToRoleId !== roleId) return false;
  scrollToRoleId = null;
  return true;
}
