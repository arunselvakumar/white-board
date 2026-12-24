import { prisma, type PrismaClient } from "@repo/construction-db";

import {
  FeedCommentHandlers,
  type FeedCommentStore,
} from "@/src/reporting/application/feed-comment-handlers";
import { PrismaFeedCommentStore } from "@/src/reporting/infrastructure/prisma-feed-comment-store";
import type { MemberAccess } from "@/src/shared-kernel/access";

import { toEntryComment, type EntryComment } from "./activity-entries";
import { createFeed, type FeedService } from "./feed";
import { companyActorNames, type ActorNames } from "./labour-activity";

/**
 * Comments on the entries of the Feed and of a Project's Activity (ADR
 * CM-0082 §6). The entry is read as the viewer sees it first: whoever may
 * see it may read its comments and write one.
 */
export class FeedCommentsService {
  private readonly handlers: FeedCommentHandlers;

  constructor(
    private readonly feed: Pick<FeedService, "entry">,
    private readonly store: FeedCommentStore,
    private readonly actorNames: ActorNames,
  ) {
    this.handlers = new FeedCommentHandlers(store);
  }

  /** Every comment on the entry, oldest first. */
  async thread(access: MemberAccess, entryId: string): Promise<EntryComment[]> {
    const entry = await this.feed.entry(access, entryId);
    const comments = await this.store.thread(access.workspaceId, entry);
    const names = await this.actorNames(
      access.workspaceId,
      comments.map((comment) => comment.snapshot.createdBy),
    );
    return comments.map((comment) => toEntryComment(access, comment, names));
  }

  async write(
    access: MemberAccess,
    entryId: string,
    body: string,
  ): Promise<EntryComment> {
    const entry = await this.feed.entry(access, entryId);
    const comment = await this.handlers.write(access, entry, body);
    const names = await this.actorNames(access.workspaceId, [access.userId]);
    return toEntryComment(access, comment, names);
  }

  delete(access: MemberAccess, commentId: string): Promise<void> {
    return this.handlers.delete(access, commentId);
  }
}

export function createFeedComments(deps?: {
  prisma?: PrismaClient;
}): FeedCommentsService {
  const db = deps?.prisma ?? prisma;
  return new FeedCommentsService(
    createFeed({ prisma: db }),
    new PrismaFeedCommentStore(db),
    companyActorNames(db),
  );
}
