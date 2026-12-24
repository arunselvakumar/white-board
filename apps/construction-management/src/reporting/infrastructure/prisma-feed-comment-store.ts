import { Prisma, prisma, type PrismaClient } from "@repo/construction-db";

import { recordAudit, type AuditEvent } from "@/src/shared-kernel/audit";

import type {
  CommentPreview,
  CommentScope,
  FeedCommentStore,
} from "../application/feed-comment-handlers";
import { FeedComment } from "../domain/feed-comment";
import {
  subjectKey,
  type FeedSubject,
  type FeedSubjectKind,
} from "../domain/feed-entry-id";

type Row = Prisma.ConstructionReportingFeedCommentGetPayload<object>;

function toComment(row: Row): FeedComment {
  return FeedComment.restore({
    id: row.id,
    workspaceId: row.workspaceId,
    entry: {
      kind: row.subjectKind as FeedSubjectKind,
      id: row.subjectId,
      recordKind: row.recordKind,
      projectIds: row.projectIds,
      by: row.entryBy,
    },
    body: row.body,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
    deletedBy: row.deletedBy,
  });
}

function inScope(scope: CommentScope): Prisma.Sql {
  const { kind, recordKinds, projectIds, by } = scope;
  const conditions = [
    Prisma.sql`f.subject_kind = ${kind}`,
    ...(recordKinds == null
      ? []
      : [Prisma.sql`f.record_kind = ANY(${[...recordKinds]}::text[])`]),
    ...(projectIds == null
      ? []
      : [Prisma.sql`f.project_ids && ${[...projectIds]}::uuid[]`]),
    ...(by == null ? [] : [Prisma.sql`f.entry_by = ${by}`]),
  ];
  return Prisma.sql`(${Prisma.join(conditions, " AND ")})`;
}

/** `construction_reporting.feed_comments`. */
export class PrismaFeedCommentStore implements FeedCommentStore {
  constructor(private readonly db: PrismaClient = prisma) {}

  async previews(
    workspaceId: string,
    subjects: readonly FeedSubject[],
    latest: number,
  ): Promise<Map<string, CommentPreview>> {
    const ids = [...new Set(subjects.map((subject) => subject.id))];
    if (ids.length === 0) return new Map();
    const ranked = await this.db.$queryRaw<
      { id: string; total: bigint }[]
    >(Prisma.sql`
      SELECT id::text AS id, total FROM (
        SELECT f.id,
          count(*) OVER (PARTITION BY f.subject_kind, f.subject_id) AS total,
          row_number() OVER (PARTITION BY f.subject_kind, f.subject_id
            ORDER BY f.created_at DESC, f.id DESC) AS place
        FROM construction_reporting.feed_comments f
        WHERE f.workspace_id = ${workspaceId} AND f.deleted_at IS NULL
          AND f.subject_id = ANY(${ids}::uuid[])
      ) ranked
      WHERE place <= ${latest}
    `);
    const totals = new Map(ranked.map((row) => [row.id, Number(row.total)]));
    const rows = await this.db.constructionReportingFeedComment.findMany({
      where: { id: { in: [...totals.keys()] } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const previews = new Map<string, CommentPreview>();
    for (const row of rows) {
      const comment = toComment(row);
      const key = subjectKey(comment.snapshot.entry);
      const preview = previews.get(key);
      if (preview == null)
        previews.set(key, {
          count: totals.get(row.id) ?? 1,
          latest: [comment],
        });
      else preview.latest.push(comment);
    }
    return previews;
  }

  async thread(
    workspaceId: string,
    subject: FeedSubject,
  ): Promise<FeedComment[]> {
    const rows = await this.db.constructionReportingFeedComment.findMany({
      where: {
        workspaceId,
        subjectKind: subject.kind,
        subjectId: subject.id,
        deletedAt: null,
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(toComment);
  }

  async find(workspaceId: string, id: string): Promise<FeedComment | null> {
    const row = await this.db.constructionReportingFeedComment.findFirst({
      where: { id, workspaceId, deletedAt: null },
    });
    return row == null ? null : toComment(row);
  }

  async add(comment: FeedComment, audit: AuditEvent): Promise<void> {
    const { entry, ...state } = comment.snapshot;
    await this.db.$transaction(async (tx) => {
      await tx.constructionReportingFeedComment.create({
        data: {
          ...state,
          subjectKind: entry.kind,
          subjectId: entry.id,
          recordKind: entry.recordKind,
          projectIds: [...entry.projectIds],
          entryBy: entry.by,
        },
      });
      await recordAudit(tx, audit);
    });
  }

  async remove(comment: FeedComment, audit: AuditEvent): Promise<void> {
    const { id, deletedAt, deletedBy } = comment.snapshot;
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.constructionReportingFeedComment.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt, deletedBy },
      });
      if (count > 0) await recordAudit(tx, audit);
    });
  }

  async count(
    filter: Parameters<FeedCommentStore["count"]>[0],
  ): Promise<number> {
    if (filter.scopes.length === 0) return 0;
    const { timeZone, from, to } = filter;
    const rows = await this.db.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT count(*) AS total
      FROM construction_reporting.feed_comments f
      WHERE f.workspace_id = ${filter.workspaceId} AND f.deleted_at IS NULL
        AND f.created_at >= ${from}::date::timestamp AT TIME ZONE ${timeZone}
        AND f.created_at < (${to}::date + 1)::timestamp AT TIME ZONE ${timeZone}
        AND (${Prisma.join(filter.scopes.map(inScope), " OR ")})
    `);
    return Number(rows[0]?.total ?? 0);
  }
}
