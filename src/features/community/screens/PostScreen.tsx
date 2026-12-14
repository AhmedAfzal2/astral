import { router, Stack, useLocalSearchParams } from "expo-router";
import { Ellipsis, EllipsisVertical } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { Cover } from "../components/Cover";
import { IconButton } from "../components/IconButton";
import { PostDetails } from "../components/PostDetails";
import { useCoverHeader } from "../hooks/useCoverHeader";
import { openCommunity } from "../navigation";
import { type Post, useDeletePost, usePost, useToggleStar } from "../posts";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";

/** Android menus use three stacked dots, iOS a row. */
const OptionsIcon = Platform.OS === "ios" ? Ellipsis : EllipsisVertical;

/** The cover keeps the photo's shape within these limits. The full photo is one tap away. */
const TALLEST_COVER = 4 / 5;
const WIDEST_COVER = 4 / 3;

/** One post on its own, with every object found in the photo. */
export function PostScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : null;

  const post = usePost(id);
  const deletion = useDeletePost();
  const star = useToggleStar();
  const [refreshing, setRefreshing] = useState(false);

  const { width } = useWindowDimensions();
  const shape = post.data ? post.data.image_width / post.data.image_height : 1;
  const photoHeight = width / Math.min(WIDEST_COVER, Math.max(TALLEST_COVER, shape));
  const title = post.data?.target_name ?? post.data?.target_designation ?? "Post";
  const { headerHeight, headerOptions, onScroll } = useCoverHeader(title, photoHeight);

  const refresh = async () => {
    setRefreshing(true);
    await post.refetch();
    setRefreshing(false);
  };

  if (!post.data) {
    return (
      <View className="flex-1 justify-center gap-[16px] bg-char p-[24px]">
        <Stack.Screen options={{ title: "Post" }} />
        {post.isError ? (
          <>
            <Text className="text-body text-white/70">{post.error.message}</Text>
            <Button title="Try again" onPress={() => post.refetch()} />
          </>
        ) : post.data === null ? (
          <Text className="text-center text-body text-white/50">This post was deleted.</Text>
        ) : (
          <ActivityIndicator color={palette.white} />
        )}
      </View>
    );
  }

  const { data } = post;
  const actionError = deletion.error ?? star.error;
  const isOwn = data.user_id === userId;

  const openMenu = () =>
    Alert.alert("Your post", undefined, [
      {
        text: "Delete post",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete this post?", "The photo and its details will be removed for everyone.", [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: () => deletion.mutate(data, { onSuccess: () => router.back() }) },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          ...headerOptions,
          headerRight: () =>
            isOwn ? (
              <IconButton
                icon={OptionsIcon}
                edge="end"
                label={deletion.isPending ? "Deleting post" : "Post options"}
                color={withAlpha(palette.white, deletion.isPending ? 0.5 : 1)}
                disabled={deletion.isPending}
                onPress={openMenu}
              />
            ) : null,
        }}
      />
      <ScrollView
        className="flex-1 bg-char"
        onScroll={onScroll}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            progressViewOffset={headerHeight}
            tintColor={palette.white}
            colors={[palette.ink]}
            progressBackgroundColor={palette.white}
          />
        }
      >
        <Pressable
          onPress={() => openCommunity.photo(data.id)}
          accessibilityRole="imagebutton"
          accessibilityLabel={data.objects.length > 0 ? "Open the full photo with labels" : "Open the full photo"}
          android_ripple={ripple.photo}
          className="ios:active:opacity-70"
        >
          <Cover path={data.preview_path} height={photoHeight} />
        </Pressable>
        {actionError ? (
          <Text className="px-[16px] pt-[16px] text-body text-red-300" accessibilityLiveRegion="polite">
            {actionError.message}
          </Text>
        ) : null}
        <PostDetails
          post={data}
          onToggleStar={(item: Post) => star.mutate({ postId: item.id, starred: !item.starred })}
          onOpenTarget={(item: Post) => item.target_id && openCommunity.target(item.target_id)}
          onOpenObject={openCommunity.target}
          onOpenAuthor={(item: Post) => openCommunity.user(item.user_id)}
        />
      </ScrollView>
    </>
  );
}
