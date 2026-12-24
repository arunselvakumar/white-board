import type { AuditEvent } from "@/src/shared-kernel/audit";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";
import { notFound } from "@/src/shared-kernel/domain-error";

import { FeedComment, type CommentedEntry } from "../domain/feed-comment";
import type { FeedSubject, FeedSubjectKind } from "../domain/feed-entry-id";
import type { RecordChangeScope } from "./feed-ports";

/** An entry's newest comments, oldest first, and how many it has. */
export type CommentPreview = { count: number; latest: FeedComment[] };

/** Comments on entries of this kind that the scope allows. */
export type CommentScope = RecordChangeScope & { kind: FeedSubjectKind };

export type FeedCommentStore = {
  /** By `subjectKey`; an entry without comments is left out. */
  previews(
    workspaceId: string,
    subjects: readonly FeedSubject[],
    latest: number,
  ): Promise<Map<string, CommentPreview>>;
  /** Every live comment on the entry, oldest first. */
  thread(workspaceId: string, subject: FeedSubject): Promise<FeedComment[]>;
  /** A live comment, or null. */
  find(workspaceId: string, id: string): Promise<FeedComment | null>;
  add(comment: FeedComment, audit: AuditEvent): Promise<void>;
  remove(comment: FeedComment, audit: AuditEvent): Promise<void>;
  /** Live comments written on these days, on entries a scope allows. */
  count(filter: {
    workspaceId: string;
    timeZone: string;
    from: CalendarDate;
    to: CalendarDate;
    scopes: readonly CommentScope[];
  }): Promise<number>;
};

type Writer = { workspaceId: string; userId: string; role: "owner" | "member" };

const ENTITY = "feed_comment";

/**
 * Writing and deleting comments (ADR CM-0082 §6). The composition has read
 * the entry as the writer sees it, so whoever may see an entry may comment.
 */
export class FeedCommentHandlers {
  constructor(
    private readonly store: FeedCommentStore,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async write(
    by: Writer,
    entry: CommentedEntry,
    body: string,
  ): Promise<FeedComment> {
    const comment = FeedComment.write({
      workspaceId: by.workspaceId,
      entry,
      body,
      by: by.userId,
      now: this.clock(),
    });
    const { id, createdAt } = comment.snapshot;
    await this.store.add(comment, {
      workspaceId: by.workspaceId,
      actorUserId: by.userId,
      action: "feed_comment.created",
      entityType: ENTITY,
      entityId: id,
      after: { entry },
      occurredAt: createdAt,
    });
    return comment;
  }

  /** 404 `COMMENT_NOT_FOUND`; 403 `COMMENT_NOT_YOURS`. */
  async delete(by: Writer, id: string): Promise<void> {
    const comment = await this.store.find(by.workspaceId, id);
    if (comment == null)
      throw notFound("COMMENT_NOT_FOUND", "This comment was not found.");
    const now = this.clock();
    comment.delete({ by: by.userId, isOwner: by.role === "owner", now });
    const { body, createdBy } = comment.snapshot;
    await this.store.remove(comment, {
      workspaceId: by.workspaceId,
      actorUserId: by.userId,
      action: "feed_comment.deleted",
      entityType: ENTITY,
      entityId: id,
      before: { body, createdBy },
      occurredAt: now,
    });
  }
}
