import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { PostCard } from "../components/PostCard";
import { openCommunity } from "../navigation";
import { type Post, useDeletePost, usePost, useToggleStar } from "../posts";
import { palette } from "@/shared/theme";

/** One post on its own, with every object found in the photo. */
export function PostScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : null;

  const post = usePost(id);
  const deletion = useDeletePost();
  const star = useToggleStar();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await post.refetch();
    setRefreshing(false);
  };

  if (!post.data) {
    return (
      <View className="flex-1 justify-center gap-4 bg-char p-6">
        <Stack.Screen options={{ title: "Post" }} />
        {post.isError ? (
          <>
            <Text className="text-base text-white/70">{post.error.message}</Text>
            <Button title="Try again" onPress={() => post.refetch()} />
          </>
        ) : post.data === null ? (
          <Text className="text-center text-base text-white/50">This post was deleted.</Text>
        ) : (
          <ActivityIndicator color={palette.white} />
        )}
      </View>
    );
  }

  const actionError = deletion.error ?? star.error;

  return (
    <>
      <Stack.Screen options={{ title: `@${post.data.username ?? "unknown"}` }} />
      {actionError ? (
        <Text className="bg-red-500/15 px-4 py-2 text-sm text-red-300" accessibilityLiveRegion="polite">
          {actionError.message}
        </Text>
      ) : null}
      <ScrollView
        className="flex-1 bg-char"
        refreshControl={<RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={palette.white}
            colors={[palette.ink]}
            progressBackgroundColor={palette.white}
          />}
      >
        <PostCard
          post={post.data}
          isOwn={post.data.user_id === userId}
          detailed
          deleting={deletion.isPending}
          onDelete={(item: Post) => deletion.mutate(item, { onSuccess: () => router.back() })}
          onToggleStar={(item: Post) => star.mutate({ postId: item.id, starred: !item.starred })}
          onOpenImage={(item: Post) => openCommunity.photo(item.id)}
          onOpenTarget={(item: Post) => item.target_id && openCommunity.target(item.target_id)}
          onOpenObject={openCommunity.target}
          onOpenAuthor={(item: Post) => openCommunity.user(item.user_id)}
        />
      </ScrollView>
    </>
  );
}
