import { Prisma, prisma, type PrismaClient } from "@repo/construction-db";

import { pageAfter } from "@/src/shared-kernel/activity-key";
import {
  AUDIT_SUBJECT,
  auditChangesFrom,
  readAuditChanges,
  type AuditChangeMatch,
} from "@/src/shared-kernel/audit-reader";
import { isUuid } from "@/src/shared-kernel/ids";

import {
  recordKey,
  type FeedRecord,
  type RecordChangeFilter,
  type RecordChangeRow,
  type RecordChangeScope,
  type RecordChangeSource,
  type RecordChangeWindow,
  type RecordRef,
  type SignedInMember,
} from "../application/feed-ports";
import { batchChanges } from "../domain/feed-batches";
import { CHANGED_FIELDS, SHOWN_VALUES } from "../domain/changed-fields";
import { ACCESS_ACTIONS, HIDDEN_ACTIONS } from "../domain/record-changes";
import {
  RECORD_TABLES,
  recordRowsSql,
  recordsOnProjectsSql,
} from "./record-directory";

/** The audit trail's own word for a kind, where a document's file says another. */
const ALSO_KNOWN_AS: Readonly<Record<string, string>> = {
  equipment_sheet: "equipment_usage",
};

/** Every name the audit trail has for these kinds. */
function entityTypes(kinds: readonly string[]): string[] {
  return kinds.flatMap((kind) => {
    const other = ALSO_KNOWN_AS[kind];
    return other == null ? [kind] : [kind, other];
  });
}

/** Events about a record on one of the Projects, or whose payload names one. */
function onProjects(
  workspaceId: string,
  projectIds: readonly string[],
  kinds: readonly string[],
): Prisma.Sql {
  const records = kinds.flatMap((kind) => {
    const ids = recordsOnProjectsSql(workspaceId, kind, projectIds);
    if (ids == null) return [];
    return [
      Prisma.sql`(${AUDIT_SUBJECT.type} = ANY(${entityTypes([kind])}::text[]) AND ${AUDIT_SUBJECT.id} IN (${ids}))`,
    ];
  });
  return Prisma.sql`(${Prisma.join(
    [
      Prisma.sql`${AUDIT_SUBJECT.projectId} = ANY(${[...projectIds]}::text[])`,
      ...records,
    ],
    " OR ",
  )})`;
}

function inScope(workspaceId: string, scope: RecordChangeScope): Prisma.Sql {
  const { recordKinds, projectIds, by } = scope;
  const conditions = [
    ...(recordKinds == null
      ? []
      : [
          Prisma.sql`${AUDIT_SUBJECT.type} = ANY(${entityTypes(recordKinds)}::text[])`,
        ]),
    ...(projectIds == null
      ? []
      : [
          onProjects(
            workspaceId,
            projectIds,
            recordKinds ?? Object.keys(RECORD_TABLES),
          ),
        ]),
    ...(by == null ? [] : [Prisma.sql`c.actor_user_id = ${by}`]),
  ];
  return conditions.length === 0
    ? Prisma.sql`TRUE`
    : Prisma.sql`(${Prisma.join(conditions, " AND ")})`;
}

function matching(filter: RecordChangeFilter): AuditChangeMatch {
  const { workspaceId, scopes } = filter;
  const kinds = scopes.flatMap((scope) => scope.recordKinds ?? []);
  return {
    workspaceId,
    timeZone: filter.timeZone,
    before: null,
    from: filter.from,
    to: filter.to,
    entityTypes: scopes.some((scope) => scope.recordKinds == null)
      ? null
      : entityTypes(kinds),
    actions: filter.access === "only" ? ACCESS_ACTIONS : null,
    withoutActions:
      filter.access === "without"
        ? [...HIDDEN_ACTIONS, ...ACCESS_ACTIONS]
        : HIDDEN_ACTIONS,
    where: Prisma.sql`AND (${Prisma.join(
      scopes.map((scope) => inScope(workspaceId, scope)),
      " OR ",
    )})`,
  };
}

/**
 * The feeds' record changes (ADR CM-0080 §3, CM-0082 §3), read from the
 * audit trail, and the records they name.
 */
export class PrismaRecordChanges implements RecordChangeSource {
  constructor(private readonly db: PrismaClient = prisma) {}

  async changes(window: RecordChangeWindow): Promise<RecordChangeRow[]> {
    if (window.scopes.length === 0) return [];
    const { timeZone, before } = window;
    const changes = await readAuditChanges(this.db, {
      ...matching(window),
      before,
      // The cursor's own instant may have nothing left after the cursor.
      instants: window.limit + 1,
      changedFields: CHANGED_FIELDS,
      shownValues: SHOWN_VALUES,
    });
    const rows = batchChanges(changes, timeZone).map(
      (batch): RecordChangeRow => ({ ...batch, kind: "record" }),
    );
    return pageAfter(rows, before, window.limit);
  }

  async count(filter: RecordChangeFilter): Promise<number> {
    if (filter.scopes.length === 0) return 0;
    const rows = await this.db.$queryRaw<{ entries: bigint }[]>(Prisma.sql`
      SELECT count(DISTINCT (c.occurred_at, c.actor_user_id, c.action, ${AUDIT_SUBJECT.type})) AS entries
      ${auditChangesFrom(matching(filter))}
    `);
    return Number(rows[0]?.entries ?? 0);
  }

  async signedIn(
    filter: Parameters<RecordChangeSource["signedIn"]>[0],
  ): Promise<SignedInMember[]> {
    const rows = await this.db.$queryRaw<SignedInMember[]>(Prisma.sql`
      SELECT * FROM (
        SELECT DISTINCT ON (c.entity_id) c.entity_id AS "memberId", m.name,
          c.occurred_at AS at, c.after ->> 'device' AS device
        ${auditChangesFrom({
          ...matching({
            ...filter,
            access: "only",
            scopes: [{ recordKinds: null, projectIds: null, by: null }],
          }),
          actions: ["team_member.signed_in"],
          join: Prisma.sql`JOIN construction_organization.team_members m
            ON m.workspace_id = c.workspace_id AND m.id::text = c.entity_id`,
        })}
        ORDER BY c.entity_id, c.occurred_at DESC
      ) latest
      ORDER BY at DESC, "memberId"
    `);
    return rows;
  }

  async roleNames(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    const wanted = [...new Set(ids)].filter(isUuid);
    if (wanted.length === 0) return new Map();
    const roles = await this.db.constructionOrganizationRole.findMany({
      where: { workspaceId, id: { in: wanted } },
      select: { id: true, name: true },
    });
    return new Map(roles.map((role) => [role.id, role.name]));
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
        user_id: string | null;
      }[]
    >(Prisma.join(reads, " UNION ALL "));
    return new Map(
      rows.map((row) => [
        recordKey(row),
        {
          name: row.name,
          projectId: row.project_id,
          deleted: row.deleted,
          userId: row.user_id,
        },
      ]),
    );
  }
}
