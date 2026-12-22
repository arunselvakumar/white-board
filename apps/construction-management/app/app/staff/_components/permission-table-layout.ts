import {
  MANAGE_DEPARTMENTS_MENU,
  flagsUsed,
  type MatrixCategory,
} from "@/lib/permission-matrix";
import { MENUS, type Flag } from "@/src/shared-kernel/access";

/*
 * The matrix tables' measurements, shared with their skeleton. Not in
 * `permission-table.tsx`: that is a client file, and the skeleton renders
 * on the server.
 */

export const MATRIX_STICKY_CELL =
  "bg-card sticky left-0 z-10 w-56 min-w-56 pl-4";

/** The columns a category uses, the same whatever the search leaves. */
export function columnsOf(category: Pick<MatrixCategory, "key">): Flag[] {
  return flagsUsed(
    MENUS.filter(
      (menu) =>
        menu.category === category.key && menu.key !== MANAGE_DEPARTMENTS_MENU,
    ),
  );
}

/** 14rem for the names and 5rem a column, before the table scrolls. */
export function matrixMinWidth(columns: number): string {
  return `${String(14 + columns * 5)}rem`;
}
