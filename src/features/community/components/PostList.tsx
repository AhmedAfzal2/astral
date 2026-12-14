import { type ReactElement, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  RefreshControl,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Button } from "@/features/auth/components";
import { palette } from "@/shared/theme";
import { openCommunity } from "../navigation";
import { type FeedFilters, type Post, useFeed, useToggleStar } from "../posts";
import { PostCard } from "./PostCard";
import { PostTile } from "./PostTile";

const GRID_GAP = 2;

type Props = {
  filters: FeedFilters;
  header?: ReactElement;
  emptyText: string;
  /** Shown under the header in place of the posts. */
  replacement?: ReactElement;
  /** 1 shows full posts. 2 or 3 show a grid of photos, with captions only in 2 columns. */
  columns?: 1 | 2 | 3;
  /** Refreshed together with the posts when the user pulls down. */
  onRefresh?: () => Promise<unknown>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Height of a see-through header over the list, so the refresh spinner shows below it. */
  headerHeight?: number;
};

/** Grey shapes in place of the posts while the first page loads. */
function LoadingPosts({ columns, tileWidth }: { columns: number; tileWidth: number }) {
  if (columns > 1) {
    return (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading photos"
        className="flex-row flex-wrap"
        style={{ gap: GRID_GAP }}
      >
        {Array.from({ length: columns * 2 }, (_, key) => (
          <View key={key} className="bg-white/10" style={{ width: tileWidth, height: tileWidth }} />
        ))}
      </View>
    );
  }
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading posts">
      {[0, 1].map((key) => (
        <View key={key} className="pb-[32px]">
          <View className="aspect-[4/3] w-full bg-white/10" />
          <View className="gap-[10px] px-[16px] pt-[14px]">
            <View className="flex-row items-center gap-[8px]">
              <View className="h-[28px] w-[28px] rounded-full bg-white/10" />
              <View className="h-[12px] w-1/4 rounded-[4px] bg-white/10" />
            </View>
            <View className="h-[16px] w-2/5 rounded-[4px] bg-white/10" />
            <View className="h-[12px] w-3/5 rounded-[4px] bg-white/10" />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Posts newest first, as cards or a grid of photos, loading more on scroll, with pull to refresh. */
export function PostList({ filters, header, emptyText, replacement, columns = 1, onRefresh, onScroll, headerHeight = 0 }: Props) {
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((width - GRID_GAP * (columns - 1)) / columns);
  const feed = useFeed(filters);
  const star = useToggleStar();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([feed.refetch(), onRefresh?.()]);
    setRefreshing(false);
  };

  const empty = feed.isPending ? (
    <LoadingPosts columns={columns} tileWidth={tileWidth} />
  ) : feed.isError ? (
    <View className="gap-[16px] p-[24px]">
      <Text className="text-body text-white/70">{feed.error.message}</Text>
      <Button title="Try again" onPress={() => feed.refetch()} />
    </View>
  ) : (
    <Text className="p-[24px] text-center text-body text-white/50">{emptyText}</Text>
  );

  return (
    <>
      {star.error ? (
        <Text className="bg-ink px-[16px] py-[8px] text-body text-white" accessibilityLiveRegion="polite">
          {star.error.message}
        </Text>
      ) : null}
      <FlatList
        className="flex-1 bg-char"
        data={replacement ? [] : feed.posts}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: GRID_GAP, marginBottom: GRID_GAP } : undefined}
        onScroll={onScroll}
        scrollEventThrottle={32}
        keyExtractor={(post) => post.id}
        ListHeaderComponent={header}
        ListEmptyComponent={replacement ?? empty}
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <ActivityIndicator className="my-[24px]" color={palette.white} />
          ) : feed.isFetchNextPageError ? (
            <Button title="Couldn't load more. Try again" variant="link" onPress={() => feed.fetchNextPage()} />
          ) : undefined
        }
        renderItem={({ item }) =>
          columns > 1 ? (
            <PostTile
              post={item}
              width={tileWidth}
              captioned={columns === 2}
              onOpenPost={(post: Post) => openCommunity.post(post.id)}
            />
          ) : (
            <PostCard
              post={item}
              onToggleStar={(post: Post) => star.mutate({ postId: post.id, starred: !post.starred })}
              onOpenPost={(post: Post) => openCommunity.post(post.id)}
              onOpenTarget={(post: Post) => post.target_id && openCommunity.target(post.target_id)}
              onOpenAuthor={(post: Post) => openCommunity.user(post.user_id)}
            />
          )
        }
        onEndReached={() => {
          if (!replacement && feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            progressViewOffset={headerHeight}
            onRefresh={refresh}
            tintColor={palette.white}
            colors={[palette.ink]}
            progressBackgroundColor={palette.white}
          />
        }
        keyboardShouldPersistTaps="handled"
      />
    </>
  );
}
