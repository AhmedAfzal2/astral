import { type InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { countPosts, createPost, deletePost, FEED_PAGE_SIZE, fetchFeed, type NewPost, setStar } from "./postsApi";
import type { PreparedImage } from "./prepareImage";
import type { FeedCursor, FeedFilters, Post, SolveStatus } from "./types";

const FEED_KEY = "feed";
const SOLVING: SolveStatus[] = ["pending", "submitting", "submitted"];
/** How often a list showing a photo still being solved checks for the result. */
const SOLVING_REFRESH_MS = 20_000;
const POST_COUNT_KEY = "postCount";
const STAR_KEY = "star";

/** The feed for the given filters, a page at a time, refreshed while any shown photo is being solved. */
export function useFeed(filters: FeedFilters) {
  const query = useInfiniteQuery({
    queryKey: [FEED_KEY, filters],
    initialPageParam: null as FeedCursor,
    queryFn: async ({ pageParam }) => {
      const result = await fetchFeed(pageParam, filters);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    getNextPageParam: (lastPage: Post[]): FeedCursor => {
      if (lastPage.length < FEED_PAGE_SIZE) return null;
      const last = lastPage[lastPage.length - 1];
      return { createdAt: last.created_at, id: last.id };
    },
    refetchInterval: (current) =>
      current.state.data?.pages.some((page) => page.some((post) => SOLVING.includes(post.solve_status)))
        ? SOLVING_REFRESH_MS
        : false,
  });
  return { ...query, posts: query.data?.pages.flat() ?? [] };
}

/** Number of posts of one target or by one person. */
export function usePostCount(filters: Pick<FeedFilters, "targetId" | "authorId">) {
  return useQuery({
    queryKey: [POST_COUNT_KEY, filters],
    queryFn: async () => {
      const result = await countPosts(filters);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
  });
}

function usePostsChanged() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [FEED_KEY] }),
      queryClient.invalidateQueries({ queryKey: [POST_COUNT_KEY] }),
    ]);
}

export function useCreatePost(userId: string) {
  const postsChanged = usePostsChanged();
  return useMutation({
    mutationFn: async ({ post, images }: { post: NewPost; images: { full: PreparedImage; preview: PreparedImage } }) => {
      const result = await createPost(userId, post, images);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    onSuccess: postsChanged,
  });
}

export function useDeletePost() {
  const postsChanged = usePostsChanged();
  return useMutation({
    mutationFn: async (post: Pick<Post, "id" | "image_path" | "preview_path">) => {
      const result = await deletePost(post);
      if (!result.ok) throw new Error(result.message);
    },
    onSuccess: postsChanged,
  });
}

type FeedSnapshot = [readonly unknown[], InfiniteData<Post[]> | undefined][];

/**
 * Stars or unstars a post. The change shows straight away in every list holding the post and
 * is undone if the server refuses it. Taps run one after another, so quick taps end in the
 * state the user sees.
 */
export function useToggleStar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: [STAR_KEY],
    scope: { id: STAR_KEY },
    mutationFn: async ({ postId, starred }: { postId: string; starred: boolean }) => {
      const result = await setStar(postId, starred);
      if (!result.ok) throw new Error(result.message);
    },
    onMutate: async ({ postId, starred }): Promise<{ previous: FeedSnapshot }> => {
      await queryClient.cancelQueries({ queryKey: [FEED_KEY] });
      const previous = queryClient.getQueriesData<InfiniteData<Post[]>>({ queryKey: [FEED_KEY] });
      queryClient.setQueriesData<InfiniteData<Post[]>>({ queryKey: [FEED_KEY] }, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) =>
                page.map((post) =>
                  post.id === postId && post.starred !== starred
                    ? { ...post, starred, star_count: post.star_count + (starred ? 1 : -1) }
                    : post,
                ),
              ),
            }
          : data,
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: [STAR_KEY] }) === 1) {
        return queryClient.invalidateQueries({ queryKey: [FEED_KEY] });
      }
    },
  });
}
