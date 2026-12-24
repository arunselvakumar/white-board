import {
  queryOptions,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";

import type { ListConstructionReportingFeedCommentsResponseModel } from "@/app/api/construction/reporting/feed/comments/comment-models";
import type { ConstructionReportingFeedCommentResponseModel } from "@/app/api/construction/reporting/feed/entry-models";

import { FEED_API, FEED_KEY, FEED_SUMMARY_KEY } from "./activity";
import { postJson } from "./direct-upload";
import { apiJson } from "./http";
import { PROJECT_ACTIVITY_KEY } from "./projects";

export type FeedComment = ConstructionReportingFeedCommentResponseModel;
type Thread = ListConstructionReportingFeedCommentsResponseModel;
type Comments = { count: number; latest: FeedComment[] };

const FEED_COMMENTS_API = `${FEED_API}/comments`;

function threadKey(entryId: string) {
  return ["reporting", "feed-comments", entryId] as const;
}

/** Every comment on an entry, for one with more than the feed carries. */
export function feedCommentsQuery(entryId: string) {
  return queryOptions({
    queryKey: threadKey(entryId),
    queryFn: ({ meta }) =>
      apiJson<Thread>(
        `${FEED_COMMENTS_API}?${new URLSearchParams({ entryId }).toString()}`,
        undefined,
        meta,
      ),
  });
}

type EntryPages = InfiniteData<{
  items: { id: string; comments: Comments }[];
}>;

/**
 * Changes an entry's comments on every feed read so far, so a feed of many
 * pages is not read again for one comment.
 */
function changeComments(
  queryClient: QueryClient,
  entryId: string,
  change: (comments: Comments) => Comments,
): void {
  for (const queryKey of [FEED_KEY, PROJECT_ACTIVITY_KEY])
    queryClient.setQueriesData<EntryPages>({ queryKey }, (data) =>
      data == null
        ? data
        : {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((entry) =>
                entry.id === entryId
                  ? { ...entry, comments: change(entry.comments) }
                  : entry,
              ),
            })),
          },
    );
}

/** The comments shown first, as the feeds carry them. */
const LATEST = 3;

export function useAddFeedComment(entryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      postJson<FeedComment>(FEED_COMMENTS_API, { entryId, body }),
    onSuccess: (comment) => {
      changeComments(queryClient, entryId, ({ count, latest }) => ({
        count: count + 1,
        latest: [...latest, comment].slice(-LATEST),
      }));
      queryClient.setQueryData<Thread>(threadKey(entryId), (thread) =>
        thread == null ? thread : { items: [...thread.items, comment] },
      );
      // Not waited for: the comment is in place, the day's count can follow.
      void queryClient.invalidateQueries({ queryKey: FEED_SUMMARY_KEY });
    },
  });
}

export function useDeleteFeedComment(entryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) =>
      postJson<undefined>(
        `${FEED_COMMENTS_API}/${encodeURIComponent(commentId)}/delete`,
        {},
      ),
    onSuccess: (_, commentId) => {
      const without = (comments: readonly FeedComment[]) =>
        comments.filter((comment) => comment.id !== commentId);
      changeComments(queryClient, entryId, ({ count, latest }) => ({
        count: Math.max(0, count - 1),
        latest: without(latest),
      }));
      queryClient.setQueryData<Thread>(threadKey(entryId), (thread) =>
        thread == null ? thread : { items: without(thread.items) },
      );
      void queryClient.invalidateQueries({ queryKey: FEED_SUMMARY_KEY });
    },
  });
}
