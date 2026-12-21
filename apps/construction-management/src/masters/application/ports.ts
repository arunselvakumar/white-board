import type { LookupEntry } from "../domain/lookup-entry";
import type { LookupKind, MasterKind } from "../domain/master-kind";

/** How a write is recorded in the audit log, in the same transaction. */
export type MasterChange = {
  /** Past tense: `labour_category.updated`. */
  action: string;
  /** The snapshot before the change; null for a new row. */
  before: unknown;
  by: string;
  now: Date;
};

export type LookupStore = {
  /** Live rows (enabled and disabled), by name. */
  list(kind: LookupKind, workspaceId: string): Promise<LookupEntry[]>;
  find(
    kind: LookupKind,
    workspaceId: string,
    id: string,
  ): Promise<LookupEntry | null>;
  /** Inserts and audits; 409 `<ENTITY>_NAME_IN_USE` for a live name. */
  insert(entry: LookupEntry, change: MasterChange): Promise<void>;
  /**
   * Writes the entry when its stored `updatedAt` is still `expectedUpdatedAt`
   * and audits; 409 `<ENTITY>_CHANGED` otherwise, `<ENTITY>_NAME_IN_USE` for
   * a live name.
   */
  update(
    entry: LookupEntry,
    expectedUpdatedAt: Date,
    change: MasterChange,
  ): Promise<void>;
};

/**
 * Whether another context still points at a masters row (Employees, vendor
 * rate cards, attendance). Implemented with plain reads of those tables.
 */
export type MasterUsage = (
  kind: MasterKind,
  workspaceId: string,
  id: string,
) => Promise<boolean>;
