import { type InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { countPosts, createPost, deletePost, FEED_PAGE_SIZE, fetchFeed, fetchPost, fetchProfileTotals, type NewPost, setStar } from "./postsApi";
import type { PreparedImage } from "./prepareImage";
import type { FeedCursor, FeedFilters, Post, SolveStatus } from "./types";

const FEED_KEY = "feed";
const SOLVING: SolveStatus[] = ["pending", "submitting", "submitted"];
/** How often a list showing a photo still being solved checks for the result. */
const SOLVING_REFRESH_MS = 20_000;
const POST_KEY = "post";
const POST_COUNT_KEY = "postCount";
const PROFILE_TOTALS_KEY = "profileTotals";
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
      current.state.data?.pages.some((page) => page.some(isSolving))
        ? SOLVING_REFRESH_MS
        : false,
  });
  return { ...query, posts: query.data?.pages.flat() ?? [] };
}

function isSolving(post: Post): boolean {
  return SOLVING.includes(post.solve_status);
}

/**
 * One post, for the post page. A post already loaded in a list shows straight away while the
 * latest version loads. Refreshed while the photo is being solved. Null if the post is gone.
 */
export function usePost(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [POST_KEY, id],
    queryFn: async () => {
      const result = await fetchPost(id);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    placeholderData: () => {
      for (const [, data] of queryClient.getQueriesData<InfiniteData<Post[]>>({ queryKey: [FEED_KEY] })) {
        const found = data?.pages.flat().find((post) => post.id === id);
        if (found) return found;
      }
      return undefined;
    },
    refetchInterval: (current) => (current.state.data && isSolving(current.state.data) ? SOLVING_REFRESH_MS : false),
  });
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

export function useProfileTotals(userId: string) {
  return useQuery({
    queryKey: [PROFILE_TOTALS_KEY, userId],
    queryFn: async () => {
      const result = await fetchProfileTotals(userId);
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
      queryClient.invalidateQueries({ queryKey: [POST_KEY] }),
      queryClient.invalidateQueries({ queryKey: [POST_COUNT_KEY] }),
      queryClient.invalidateQueries({ queryKey: [PROFILE_TOTALS_KEY] }),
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

type Snapshot = [readonly unknown[], unknown][];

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
    onMutate: async ({ postId, starred }): Promise<{ previous: Snapshot }> => {
      const update = (post: Post): Post =>
        post.id === postId && post.starred !== starred
          ? { ...post, starred, star_count: post.star_count + (starred ? 1 : -1) }
          : post;
      await Promise.all([
        queryClient.cancelQueries({ queryKey: [FEED_KEY] }),
        queryClient.cancelQueries({ queryKey: [POST_KEY, postId] }),
      ]);
      const previous: Snapshot = [
        ...queryClient.getQueriesData<InfiniteData<Post[]>>({ queryKey: [FEED_KEY] }),
        ...queryClient.getQueriesData<Post | null>({ queryKey: [POST_KEY, postId] }),
      ];
      queryClient.setQueriesData<InfiniteData<Post[]>>({ queryKey: [FEED_KEY] }, (data) =>
        data ? { ...data, pages: data.pages.map((page) => page.map(update)) } : data,
      );
      queryClient.setQueriesData<Post | null>({ queryKey: [POST_KEY, postId] }, (data) => (data ? update(data) : data));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: [STAR_KEY] }) === 1) {
        return Promise.all([
          queryClient.invalidateQueries({ queryKey: [FEED_KEY] }),
          queryClient.invalidateQueries({ queryKey: [POST_KEY] }),
          queryClient.invalidateQueries({ queryKey: [PROFILE_TOTALS_KEY] }),
        ]);
      }
    },
  });
}
