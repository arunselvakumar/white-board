import type { Flag } from "@/src/shared-kernel/access";

/** The flags a screen that lists and changes records asks for. */
export const RECORD_FLAGS = [
  "read",
  "create",
  "update",
  "delete",
] as const satisfies readonly Flag[];

/**
 * What the viewer's Role lets them do to a screen's records. A button whose
 * flag is missing is hidden, not shown locked. Only a hint for the screen:
 * every route checks again.
 */
export type RecordActions = {
  create: boolean;
  update: boolean;
  delete: boolean;
};
