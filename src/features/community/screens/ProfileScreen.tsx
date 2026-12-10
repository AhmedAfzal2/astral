import { router, Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { Avatar } from "../components/Avatar";
import { PostList } from "../components/PostList";
import { useProfile } from "../hooks/useProfile";
import { usePostCount } from "../posts";

/** A person's username, bio and photos. On your own page you can edit it or open settings. */
export function ProfileScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { state } = useAuth();
  const isOwn = state.status === "signedIn" && state.session.user.id === id;

  const profile = useProfile(id);
  const count = usePostCount({ authorId: id });

  if (!profile.data) {
    return (
      <View className="flex-1 justify-center gap-4 bg-white p-6">
        <Stack.Screen options={{ title: "" }} />
        {profile.isError ? (
          <>
            <Text className="text-base text-zinc-700">{profile.error.message}</Text>
            <Button title="Try again" onPress={() => profile.refetch()} />
          </>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const username = `@${profile.data.username ?? "unknown"}`;
  const header = (
    <View className="gap-3 border-b border-zinc-200 bg-white p-4">
      <View className="flex-row items-center gap-4">
        <Avatar path={profile.data.avatar_path} username={profile.data.username} size={72} />
        <Text className="flex-1 text-2xl font-bold text-zinc-900">{username}</Text>
      </View>
      {profile.data.bio ? <Text className="text-base text-zinc-700">{profile.data.bio}</Text> : null}
      {count.data !== undefined ? (
        <Text className="text-sm text-zinc-500">{count.data === 1 ? "1 photo" : `${count.data} photos`}</Text>
      ) : null}
      {isOwn ? (
        <View className="flex-row gap-3 pt-1">
          <View className="flex-1">
            <Button title="Edit profile" onPress={() => router.push("/community/edit-profile")} />
          </View>
          <View className="flex-1 justify-center">
            <Button title="Settings" variant="link" onPress={() => router.push("/community/settings")} />
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: username }} />
      <PostList
        filters={{ authorId: id }}
        header={header}
        emptyText={isOwn ? "You haven't posted yet." : "No photos yet."}
        onRefresh={() => Promise.all([profile.refetch(), count.refetch()])}
      />
    </>
  );
}
