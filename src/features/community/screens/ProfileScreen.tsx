import { router, Stack, useLocalSearchParams } from "expo-router";
import { Settings } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { Avatar } from "../components/Avatar";
import { Cover } from "../components/Cover";
import { IconButton } from "../components/IconButton";
import { PostList } from "../components/PostList";
import { SkyMap } from "../components/SkyMap";
import { TextTab } from "../components/TextTab";
import { useCoverHeader } from "../hooks/useCoverHeader";
import { useProfile } from "../hooks/useProfile";
import { FEED_PAGE_SIZE, type Post, type ProfileTotals, useFeed, useProfileTotals } from "../posts";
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

/** Whole hours, or minutes while it is under an hour. */
function exposureText(seconds: number): string {
  return seconds > 0 && seconds < 3600 ? `${Math.ceil(seconds / 60)} min` : `${Math.round(seconds / 3600)} h`;
}

function Totals({ totals }: { totals: ProfileTotals | undefined }) {
  const items = [
    { label: totals?.photos === 1 ? "photo" : "photos", value: totals?.photos },
    { label: totals?.objects === 1 ? "object" : "objects", value: totals?.objects },
    { label: "exposure", value: totals && exposureText(totals.exposureSeconds) },
    { label: totals?.stars === 1 ? "star" : "stars", value: totals?.stars },
  ];
  return (
    <View className="flex-row pt-[12px]">
      {items.map(({ label, value }, index) => (
        <View key={index} className="flex-1 items-center" accessible>
          <Text className="text-title font-bold text-white">{value ?? " "}</Text>
          <Text className="text-caption text-white/50">{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** A person's best photo, name, gear, bio, totals and photos. On your own page you can edit it or open settings. */
export function ProfileScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { state } = useAuth();
  const isOwn = state.status === "signedIn" && state.session.user.id === id;

  const profile = useProfile(id);
  const totals = useProfileTotals(id);
  const [tab, setTab] = useState<"photos" | "sky">("photos");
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
    <View className="pb-[12px]">
      {cover ? (
        <Cover path={cover.preview_path} height={COVER_HEIGHT} fade>
          {person}
        </Cover>
      ) : (
        <View style={{ paddingTop: headerHeight + 8 }}>{person}</View>
      )}
      {profile.data.bio || isOwn ? (
        <View className="flex-row items-center gap-[16px] px-[16px] pt-[8px]">
          <Text className={`flex-1 text-body ${profile.data.bio ? "text-white" : "text-white/50"}`}>
            {profile.data.bio || "No bio yet"}
          </Text>
          {isOwn ? (
            <View className="-mr-[8px]">
              <Button title="Edit profile" variant="link" onPress={() => router.push("/community/edit-profile")} />
            </View>
          ) : null}
        </View>
      ) : null}
      <Totals totals={totals.data} />
      <View className="mt-[4px] flex-row border-b border-white/10" accessibilityRole="tablist">
        <TextTab even label="Photos" selected={tab === "photos"} onPress={() => setTab("photos")} />
        <TextTab even label="Sky map" selected={tab === "sky"} onPress={() => setTab("sky")} />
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
        replacement={tab === "sky" ? <SkyMap /> : undefined}
        header={header}
        emptyText={isOwn ? "You haven't posted yet." : "No photos yet."}
        onRefresh={() => Promise.all([profile.refetch(), totals.refetch()])}
        onScroll={onScroll}
        headerHeight={headerHeight}
      />
    </>
  );
}
