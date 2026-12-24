"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";

import { FormAlert } from "@/components/auth/form-alert";
import {
  feedCommentsQuery,
  useAddFeedComment,
  useDeleteFeedComment,
  type FeedComment,
} from "@/src/queries/feed-comments";
import { QueryHttpError } from "@/src/queries/http";
import { FEED_COMMENT_MAX_LENGTH } from "@/src/reporting/domain/feed-comment";

import { FeedAvatar } from "./feed-avatar";
import { dayOf, timeOn } from "./feed-time";

const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write a comment first.")
    .max(
      FEED_COMMENT_MAX_LENGTH,
      `Use at most ${String(FEED_COMMENT_MAX_LENGTH)} characters.`,
    ),
});

type CommentValues = z.infer<typeof commentSchema>;

function errorText(error: unknown, otherwise: string): string {
  return error instanceof QueryHttpError ? error.message : otherwise;
}

/** Whoever wrote it, or a word for someone whose name is gone. */
function writer(comment: FeedComment): string {
  return comment.by ?? "Former Team Member";
}

/**
 * An entry's comments, oldest first, with a box to write one (ADR CM-0082
 * §6). The feed carries the newest three; "View all" reads the rest.
 */
export function FeedComments({
  entryId,
  comments,
  timeZone,
  startWriting,
}: {
  entryId: string;
  comments: { count: number; latest: FeedComment[] };
  timeZone: string;
  /** The viewer just asked to comment. */
  startWriting: boolean;
}) {
  const [all, setAll] = useState(false);
  const thread = useQuery({ ...feedCommentsQuery(entryId), enabled: all });
  const [deleting, setDeleting] = useState<FeedComment | null>(null);
  const shown = (all ? thread.data?.items : undefined) ?? comments.latest;
  const hidden = comments.count - shown.length;
  return (
    <div className="space-y-3">
      {hidden > 0 ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto px-0"
          disabled={all && thread.isPending}
          onClick={() => {
            if (all) void thread.refetch();
            else setAll(true);
          }}
        >
          {all && thread.isFetching
            ? "Loading…"
            : all && thread.isError
              ? "Couldn't load. Try again"
              : `View all ${String(comments.count)} comments`}
        </Button>
      ) : null}
      {shown.length === 0 ? null : (
        <ol aria-label="Comments" className="space-y-3">
          {shown.map((comment) => (
            <li key={comment.id} className="flex min-w-0 gap-2.5">
              <FeedAvatar
                name={comment.by}
                className="size-7 [&_[data-slot=avatar-fallback]]:text-[10px]"
              />
              <div className="min-w-0">
                <div className="bg-muted w-fit max-w-full rounded-xl rounded-tl-sm px-3 py-2 text-sm">
                  <p className="flex flex-wrap items-baseline gap-x-1.5">
                    <span className="font-semibold">{writer(comment)}</span>
                    <time
                      dateTime={comment.createdAt}
                      className="text-muted-foreground text-xs"
                    >
                      {timeOn(
                        comment.createdAt,
                        dayOf(new Date(), timeZone),
                        timeZone,
                      )}
                    </time>
                  </p>
                  <p className="break-words whitespace-pre-wrap">
                    {comment.body}
                  </p>
                </div>
                {comment.canDelete ? (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="text-muted-foreground h-6 px-3 text-xs font-normal"
                    aria-label={`Delete ${writer(comment)}'s comment`}
                    onClick={() => {
                      setDeleting(comment);
                    }}
                  >
                    Delete
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
      <CommentForm entryId={entryId} startWriting={startWriting} />
      <DeleteCommentDialog
        entryId={entryId}
        comment={deleting}
        onClose={() => {
          setDeleting(null);
        }}
      />
    </div>
  );
}

function CommentForm({
  entryId,
  startWriting,
}: {
  entryId: string;
  startWriting: boolean;
}) {
  const fieldId = useId();
  const post = useAddFeedComment(entryId);
  const form = useForm<CommentValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: "" },
  });
  const { setFocus } = form;
  useEffect(() => {
    if (startWriting) setFocus("body");
  }, [startWriting, setFocus]);
  const error = form.formState.errors.body?.message;
  const submit = form.handleSubmit(({ body }) => {
    post.mutate(body, {
      onSuccess: () => {
        form.reset({ body: "" });
      },
    });
  });
  return (
    <form
      noValidate
      className="relative space-y-2"
      onSubmit={(event) => void submit(event)}
    >
      <Label htmlFor={fieldId} className="sr-only top-0 left-0">
        Write a comment
      </Label>
      <div className="flex items-start gap-2">
        <Textarea
          id={fieldId}
          rows={1}
          placeholder="Write a comment"
          className="max-h-40 min-h-10"
          aria-invalid={error != null}
          aria-describedby={error == null ? undefined : `${fieldId}-error`}
          {...form.register("body")}
        />
        <Button type="submit" disabled={post.isPending}>
          {post.isPending ? "Posting…" : "Post"}
        </Button>
      </div>
      {error == null ? null : (
        <p id={`${fieldId}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
      {post.isError ? (
        <FormAlert
          message={errorText(post.error, "Couldn't post. Try again.")}
        />
      ) : null}
    </form>
  );
}

function DeleteCommentDialog({
  entryId,
  comment,
  onClose,
}: {
  entryId: string;
  /** Null keeps the dialog closed. */
  comment: FeedComment | null;
  onClose: () => void;
}) {
  const removal = useDeleteFeedComment(entryId);
  const close = () => {
    removal.reset();
    onClose();
  };
  return (
    <AlertDialog
      open={comment != null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
          <AlertDialogDescription>
            It&apos;s removed for everyone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {removal.isError ? (
          <FormAlert
            message={errorText(removal.error, "Couldn't delete. Try again.")}
          />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={removal.isPending}
            onClick={() => {
              if (comment != null)
                removal.mutate(comment.id, { onSuccess: close });
            }}
          >
            {removal.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
