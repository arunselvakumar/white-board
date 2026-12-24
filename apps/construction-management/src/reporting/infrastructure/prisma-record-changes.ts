import { Prisma, prisma, type PrismaClient } from "@repo/construction-db";

import { pageAfter } from "@/src/shared-kernel/activity-key";
import {
  AUDIT_SUBJECT,
  readAuditChanges,
} from "@/src/shared-kernel/audit-reader";
import { isUuid } from "@/src/shared-kernel/ids";

import {
  recordKey,
  type FeedRecord,
  type RecordChangeRow,
  type RecordChangeSource,
  type RecordChangeWindow,
  type RecordRef,
} from "../application/feed-ports";
import { batchChanges } from "../domain/feed-batches";
import { HIDDEN_ACTIONS } from "../domain/record-changes";
import {
  RECORD_TABLES,
  recordRowsSql,
  recordsOnProjectSql,
} from "./record-directory";

/** The audit trail's own word for a kind, where a document's file says another. */
const ALSO_KNOWN_AS: Readonly<Record<string, string>> = {
  equipment_sheet: "equipment_usage",
};

/** Events about a record on the Project, or whose payload names it. */
function onProject(
  workspaceId: string,
  projectId: string,
  kinds: readonly string[],
): Prisma.Sql {
  const records = kinds.flatMap((kind) => {
    const ids = recordsOnProjectSql(workspaceId, kind, projectId);
    if (ids == null) return [];
    const names = [kind, ALSO_KNOWN_AS[kind]].filter((name) => name != null);
    return [
      Prisma.sql`(${AUDIT_SUBJECT.type} = ANY(${names}::text[]) AND ${AUDIT_SUBJECT.id} IN (${ids}))`,
    ];
  });
  return Prisma.sql`AND (${Prisma.join(
    [Prisma.sql`${AUDIT_SUBJECT.projectId} = ${projectId}`, ...records],
    " OR ",
  )})`;
}

/**
 * The Feed's record changes for the Owner (ADR CM-0080 §3), read from the
 * audit trail, and the records they name.
 */
export class PrismaRecordChanges implements RecordChangeSource {
  constructor(private readonly db: PrismaClient = prisma) {}

  async changes(window: RecordChangeWindow): Promise<RecordChangeRow[]> {
    const { workspaceId, timeZone, before, recordKinds, projectId } = window;
    const changes = await readAuditChanges(this.db, {
      workspaceId,
      timeZone,
      before,
      // The cursor's own instant may have nothing left after the cursor.
      instants: window.limit + 1,
      from: window.from,
      to: window.to,
      entityTypes:
        recordKinds == null
          ? null
          : recordKinds.flatMap((kind) => [
              kind,
              ...(ALSO_KNOWN_AS[kind] == null ? [] : [ALSO_KNOWN_AS[kind]]),
            ]),
      withoutActions: HIDDEN_ACTIONS,
      where:
        projectId == null
          ? Prisma.empty
          : onProject(
              workspaceId,
              projectId,
              recordKinds ?? Object.keys(RECORD_TABLES),
            ),
    });
    const rows = batchChanges(changes, timeZone).map(
      (batch): RecordChangeRow => ({ ...batch, kind: "record" }),
    );
    return pageAfter(rows, before, window.limit);
  }

  async records(
    workspaceId: string,
    refs: readonly RecordRef[],
  ): Promise<Map<string, FeedRecord>> {
    const idsByKind = new Map<string, Set<string>>();
    for (const ref of refs) {
      // The Company's own records are kept under its id, which is no uuid.
      if (!isUuid(ref.id)) continue;
      const ids = idsByKind.get(ref.kind) ?? new Set();
      idsByKind.set(ref.kind, ids.add(ref.id));
    }
    const reads = [...idsByKind].flatMap(([kind, ids]) => {
      const sql = recordRowsSql(workspaceId, kind, [...ids]);
      return sql == null ? [] : [sql];
    });
    if (reads.length === 0) return new Map();
    const rows = await this.db.$queryRaw<
      {
        kind: string;
        id: string;
        name: string | null;
        project_id: string | null;
        deleted: boolean;
      }[]
    >(Prisma.join(reads, " UNION ALL "));
    return new Map(
      rows.map((row) => [
        recordKey(row),
        { name: row.name, projectId: row.project_id, deleted: row.deleted },
      ]),
    );
  }
}
