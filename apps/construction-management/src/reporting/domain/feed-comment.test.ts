import { describe, expect, it } from "vitest";

import {
  FEED_COMMENT_MAX_LENGTH,
  FeedComment,
  type CommentedEntry,
} from "./feed-comment";

const now = new Date("2026-12-24T10:00:00Z");
const entry: CommentedEntry = {
  kind: "record",
  id: "019a5f3e-0000-7000-8000-000000000001",
  recordKind: "task",
  projectIds: [],
  by: "owner",
};
const write = (body: string) =>
  FeedComment.write({ workspaceId: "w", entry, body, by: "priya", now });

describe("FeedComment (ADR CM-0082 §6)", () => {
  it("keeps the words, trimmed", () => {
    expect(write("  Delivery is on Saturday. ").snapshot).toMatchObject({
      body: "Delivery is on Saturday.",
      createdBy: "priya",
      deletedAt: null,
    });
  });

  it("refuses an empty and a very long one", () => {
    expect(() => write("  ")).toThrow(
      expect.objectContaining({ code: "COMMENT_EMPTY" }),
    );
    expect(() => write("x".repeat(FEED_COMMENT_MAX_LENGTH + 1))).toThrow(
      expect.objectContaining({ code: "COMMENT_TOO_LONG" }),
    );
  });

  it("is deleted by its writer or the Owner, and by nobody else", () => {
    const deleted = (by: string, isOwner: boolean) => {
      const comment = write("Hello");
      comment.delete({ by, isOwner, now });
      return comment.snapshot.deletedBy;
    };
    expect(deleted("priya", false)).toBe("priya");
    expect(deleted("owner", true)).toBe("owner");
    expect(() => deleted("ravi", false)).toThrow(
      expect.objectContaining({ code: "COMMENT_NOT_YOURS", kind: "forbidden" }),
    );
  });
});
