import type { Prisma } from "@repo/construction-db";

/** A transaction or the client: sales reads and writes inside its commands' transactions. */
export type SalesTx = Prisma.TransactionClient;

// ---------------------------------------------------------------------------
// SalesDirectory (CM-1001): what sales reads from projects and organization
// (ADR CM-0022). Implemented in `src/composition/sales-directory.ts`.
// ---------------------------------------------------------------------------

export type SalesProjectFacts = {
  id: string;
  name: string;
};

/**
 * A Team Member (`*_member_id` columns hold these ids, not User ids). The
 * Owner is on every Project.
 */
export type SalesMemberFacts = {
  id: string;
  /** Null until the member joins. */
  userId: string | null;
  name: string;
  mobile: string | null;
  isOwner: boolean;
  /** Active and not removed. */
  active: boolean;
  /** On the Project asked about (always true for the Owner). */
  onProject: boolean;
};

export type SalesDirectory = {
  /** A live Project of the Company, or null (404 `PROJECT_NOT_FOUND`). */
  project(
    db: SalesTx,
    workspaceId: string,
    projectId: string,
  ): Promise<SalesProjectFacts | null>;
  /** Team Members by id with `onProject` answered for `projectId`; removed ones included. */
  members(
    db: SalesTx,
    workspaceId: string,
    projectId: string,
    memberIds: readonly string[],
  ): Promise<ReadonlyMap<string, SalesMemberFacts>>;
  /** Active Team Members on the Project (the Owner first), for pickers and import. */
  membersOnProject(
    db: SalesTx,
    workspaceId: string,
    projectId: string,
  ): Promise<SalesMemberFacts[]>;
  /** The caller's Team Member, with `onProject` for `projectId`. */
  memberOfUser(
    db: SalesTx,
    workspaceId: string,
    userId: string,
    projectId: string,
  ): Promise<SalesMemberFacts | null>;
  /** Names for "who did this" by User id ("Deleted user" included). */
  userNames(
    db: SalesTx,
    workspaceId: string,
    userIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;
};
