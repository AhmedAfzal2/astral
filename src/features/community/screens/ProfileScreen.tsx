import { router, Stack, useLocalSearchParams } from "expo-router";
import { Settings } from "lucide-react-native";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { Avatar } from "../components/Avatar";
import { Cover } from "../components/Cover";
import { IconButton } from "../components/IconButton";
import { PostList } from "../components/PostList";
import { useCoverHeader } from "../hooks/useCoverHeader";
import { useProfile } from "../hooks/useProfile";
import { FEED_PAGE_SIZE, type Post, useFeed, usePostCount } from "../posts";
import { palette } from "@/shared/theme";

const COVER_HEIGHT = 272;
const AVATAR = 72;

/** The most starred of someone's latest photos, or undefined if they have none. */
function bestPhoto(posts: Post[]): Post | undefined {
  return posts
    .slice(0, FEED_PAGE_SIZE)
    .reduce<Post | undefined>((best, post) => (best && best.star_count >= post.star_count ? best : post), undefined);
}

/** The telescope and camera of their latest photo that names them. */
function latestGear(posts: Post[]): string {
  const post = posts.find((item) => item.telescope || item.camera);
  return [post?.telescope, post?.camera].filter(Boolean).join(" · ");
}

/** A person's best photo, name, gear, bio and photos. On your own page you can edit it or open settings. */
export function ProfileScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { state } = useAuth();
  const isOwn = state.status === "signedIn" && state.session.user.id === id;

  const profile = useProfile(id);
  const count = usePostCount({ authorId: id });
  const { posts } = useFeed({ authorId: id });
  const cover = bestPhoto(posts);
  const gear = latestGear(posts);
  const username = profile.data?.username ?? "unknown";
  const { headerHeight, headerOptions, onScroll } = useCoverHeader(username, cover ? COVER_HEIGHT : 0);

  if (!profile.data) {
    return (
      <View className="flex-1 justify-center gap-[16px] bg-char p-[24px]">
        <Stack.Screen options={{ title: "" }} />
        {profile.isError ? (
          <>
            <Text className="text-body text-white/70">{profile.error.message}</Text>
            <Button title="Try again" onPress={() => profile.refetch()} />
          </>
        ) : (
          <ActivityIndicator color={palette.white} />
        )}
      </View>
    );
  }

  const person = (
    <View className="flex-row items-center gap-[16px] px-[16px]">
      <Avatar path={profile.data.avatar_path} username={profile.data.username} size={AVATAR} />
      <View className="flex-1 gap-[2px]">
        <Text className="text-display font-bold text-white" numberOfLines={1}>
          {username}
        </Text>
        {gear ? (
          <Text className="text-label text-white/70" numberOfLines={1}>
            {gear}
          </Text>
        ) : null}
      </View>
    </View>
  );
  const header = (
    <View className="pb-[16px]">
      {cover ? (
        <Cover path={cover.preview_path} height={COVER_HEIGHT} fade>
          {person}
        </Cover>
      ) : (
        <View style={{ paddingTop: headerHeight + 8 }}>{person}</View>
      )}
      <View className="flex-row items-center justify-between gap-[16px] px-[16px] pt-[16px]">
        <View className="flex-1 gap-[8px]">
          {profile.data.bio ? <Text className="text-body text-white">{profile.data.bio}</Text> : null}
          <Text className="text-label text-white/50">
            {count.data === undefined ? "" : count.data === 1 ? "1 photo" : `${count.data} photos`}
          </Text>
        </View>
        {isOwn ? (
          <View className="-mr-[8px]">
            <Button title="Edit profile" variant="link" onPress={() => router.push("/community/edit-profile")} />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          ...headerOptions,
          headerRight: () =>
            isOwn ? (
              <IconButton icon={Settings} edge="end" label="Settings" onPress={() => router.push("/community/settings")} />
            ) : null,
        }}
      />
      <PostList
        filters={{ authorId: id }}
        columns={2}
        header={header}
        emptyText={isOwn ? "You haven't posted yet." : "No photos yet."}
        onRefresh={() => Promise.all([profile.refetch(), count.refetch()])}
        onScroll={onScroll}
        headerHeight={headerHeight}
      />
    </>
  );
}
