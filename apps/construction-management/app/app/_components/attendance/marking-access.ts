import type { RecordActions } from "@/lib/record-actions";

/** What the viewer may do to one row of a marking sheet. */
export type MarkingAccess = {
  canMark: boolean;
  /** The saved day may be cleared. */
  canClear: boolean;
  /** Only the Role keeps the viewer from marking the row. */
  heldByRole: boolean;
};

/**
 * A row as the Role allows it (`labour.attendance`), the checks the routes
 * make: marking a new day needs Create, changing a saved one Update, and
 * clearing it Delete. `row.canMark` is the server's: active, and at that
 * place on the date.
 */
export function markingAccess(
  row: { canMark: boolean; attendance: object | null },
  actions: RecordActions,
): MarkingAccess {
  const saved = row.attendance != null;
  const mayMark = saved ? actions.update : actions.create;
  return {
    canMark: row.canMark && mayMark,
    canClear: row.canMark && saved && actions.delete,
    heldByRole: row.canMark && !mayMark,
  };
}
