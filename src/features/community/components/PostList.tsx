import { router } from "expo-router";
import { type ReactElement, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { type FeedFilters, type Post, useDeletePost, useFeed, useToggleStar } from "../posts";
import { PostCard } from "./PostCard";

type Props = {
  filters: FeedFilters;
  header: ReactElement;
  emptyText: string;
  /** Refreshed together with the posts when the user pulls down. */
  onRefresh?: () => Promise<unknown>;
};

/**
 * Posts newest first, loading more on scroll, with pull to refresh, stars and delete. Tapping a
 * post's target or author opens their page, unless the list is already showing only them.
 */
export function PostList({ filters, header, emptyText, onRefresh }: Props) {
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : null;

  const feed = useFeed(filters);
  const deletion = useDeletePost();
  const star = useToggleStar();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([feed.refetch(), onRefresh?.()]);
    setRefreshing(false);
  };

  const empty = feed.isPending ? (
    <ActivityIndicator className="mt-12" />
  ) : feed.isError ? (
    <View className="gap-4 p-6">
      <Text className="text-base text-zinc-700">{feed.error.message}</Text>
      <Button title="Try again" onPress={() => feed.refetch()} />
    </View>
  ) : (
    <Text className="p-6 text-center text-base text-zinc-500">{emptyText}</Text>
  );

  const actionError = deletion.error ?? star.error;

  return (
    <>
      {actionError ? (
        <Text className="bg-red-50 px-4 py-2 text-sm text-red-700" accessibilityLiveRegion="polite">
          {actionError.message}
        </Text>
      ) : null}
      <FlatList
        className="flex-1 bg-zinc-50"
        data={feed.posts}
        keyExtractor={(post) => post.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <ActivityIndicator className="my-6" />
          ) : feed.isFetchNextPageError ? (
            <Button title="Couldn't load more. Try again" variant="link" onPress={() => feed.fetchNextPage()} />
          ) : undefined
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            isOwn={item.user_id === userId}
            deleting={deletion.isPending && deletion.variables?.id === item.id}
            onDelete={(post) => deletion.mutate(post)}
            onToggleStar={(post: Post) => star.mutate({ postId: post.id, starred: !post.starred })}
            onOpenImage={(post: Post) =>
              router.push({ pathname: "/community/photo", params: { path: post.image_path } })
            }
            onOpenTarget={
              filters.targetId
                ? undefined
                : (post: Post) => post.target_id && router.push({ pathname: "/community/target/[id]", params: { id: post.target_id } })
            }
            currentTargetId={filters.targetId}
            onOpenObject={(targetId) => router.push({ pathname: "/community/target/[id]", params: { id: targetId } })}
            onOpenAuthor={
              filters.authorId
                ? undefined
                : (post: Post) => router.push({ pathname: "/community/user/[id]", params: { id: post.user_id } })
            }
          />
        )}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        keyboardShouldPersistTaps="handled"
      />
    </>
  );
}
