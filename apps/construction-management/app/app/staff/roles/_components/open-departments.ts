import { useEffect, useSyncExternalStore } from "react";

/*
 * What Role Management shows open, kept in memory while the app is open, so
 * a Role's page and back finds the list as it was (ADR CM-0069).
 */

/** The key of the Roles under no Department. */
const NO_DEPARTMENT_KEY = "none";

type RolesView = {
  /** Department ids, or `NO_DEPARTMENT_KEY`. */
  open: ReadonlySet<string>;
  /** The Role just added, marked New until the user leaves the list. */
  addedRoleId: string | null;
};

const CLOSED: RolesView = { open: new Set(), addedRoleId: null };

let view = CLOSED;
let scrollTo: { roleId: string; departmentKey: string } | null = null;
let leaving: ReturnType<typeof setTimeout> | undefined;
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

/** The key a Role's Department is open under. */
export function departmentKeyOf(department: SavedRole["department"]): string {
  return department?.id ?? NO_DEPARTMENT_KEY;
}

/** Opens the saved Role's Department, for the list the form returns to. */
export function showSavedRole(role: SavedRole, added: boolean) {
  const departmentKey = departmentKeyOf(role.department);
  setDepartmentOpen(departmentKey, true);
  if (added) set({ ...view, addedRoleId: role.id });
  scrollTo = { roleId: role.id, departmentKey };
}

/**
 * True once for the Role just saved: its row scrolls into view. Not while
 * the list still has the Role under the Department it was moved from.
 */
export function takeScrollTo(role: SavedRole): boolean {
  if (
    scrollTo?.roleId !== role.id ||
    scrollTo.departmentKey !== departmentKeyOf(role.department)
  )
    return false;
  scrollTo = null;
  return true;
}

/** Drops the New mark and the scroll; the open Departments stay. */
export function forgetSavedRole() {
  scrollTo = null;
  if (view.addedRoleId != null) set({ ...view, addedRoleId: null });
}

/**
 * Forgets the saved Role when the list is left. It waits a tick, because
 * React in development unmounts and mounts a component again at once.
 */
export function useForgetSavedRoleOnLeave() {
  useEffect(() => {
    clearTimeout(leaving);
    return () => {
      leaving = setTimeout(forgetSavedRole, 0);
    };
  }, []);
}
