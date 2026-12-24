import { DomainError, forbidden } from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";

import type { FeedSubject } from "./feed-entry-id";

export const FEED_COMMENT_MAX_LENGTH = 2000;

/** The entry a comment is on, as far as who may see it goes. */
export type CommentedEntry = FeedSubject & {
  /** The kind of record that changed; null for a move or a check-in. */
  recordKind: string | null;
  /** The Projects it is on; a transfer has two. */
  projectIds: readonly string[];
  /** Whose doing the entry is. */
  by: string;
};

type State = {
  id: string;
  workspaceId: string;
  entry: CommentedEntry;
  body: string;
  createdBy: string;
  createdAt: Date;
  deletedAt: Date | null;
  deletedBy: string | null;
};

/**
 * What someone wrote under an entry of the Feed or of a Project's Activity
 * (ADR CM-0082 §6). It is never edited; its writer, or the Owner, deletes it.
 */
export class FeedComment {
  private constructor(private state: State) {}

  static write(input: {
    workspaceId: string;
    entry: CommentedEntry;
    body: string;
    by: string;
    now: Date;
  }): FeedComment {
    const body = input.body.trim();
    if (body === "")
      throw new DomainError("COMMENT_EMPTY", "Write a comment first.");
    if (body.length > FEED_COMMENT_MAX_LENGTH)
      throw new DomainError(
        "COMMENT_TOO_LONG",
        `A comment has at most ${String(FEED_COMMENT_MAX_LENGTH)} characters.`,
      );
    return new FeedComment({
      id: newId(),
      workspaceId: input.workspaceId,
      entry: input.entry,
      body,
      createdBy: input.by,
      createdAt: input.now,
      deletedAt: null,
      deletedBy: null,
    });
  }

  static restore(state: State): FeedComment {
    return new FeedComment(state);
  }

  get snapshot(): Readonly<State> {
    return this.state;
  }

  delete(input: { by: string; isOwner: boolean; now: Date }): void {
    if (!input.isOwner && this.state.createdBy !== input.by)
      throw forbidden(
        "COMMENT_NOT_YOURS",
        "Only the person who wrote a comment, or the Owner, can delete it.",
      );
    this.state = { ...this.state, deletedAt: input.now, deletedBy: input.by };
  }
}
