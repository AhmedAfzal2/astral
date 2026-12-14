import { Redirect, useSegments } from "expo-router";
import { Drawer } from "expo-router/drawer";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { CommunityMenu } from "@/features/community/components/CommunityMenu";
import { useAuth } from "@/shared/auth";
import { palette, withAlpha } from "@/shared/theme";

/**
 * Community screens need a signed-in user (checked in community/_layout.tsx) with a username.
 * This waits for the profile, offers a retry if it can't load, and sends new users to pick a
 * username first. Its screens sit under a side menu that opens from the feed.
 */
export default function CommunityLayout() {
  const { state, refreshProfile } = useAuth();
  const segments = useSegments();
  if (state.status !== "signedIn" || state.profile.status === "loading") {
    return (
      <View className="flex-1 items-center justify-center bg-char">
        <ActivityIndicator color={palette.white} />
      </View>
    );
  }
  if (state.profile.status === "error") {
    return (
      <View className="flex-1 justify-center gap-[16px] bg-char p-[24px]">
        <Text className="text-body text-white/70">{state.profile.message}</Text>
        <Button title="Try again" onPress={refreshProfile} />
      </View>
    );
  }
  if (state.profile.profile.username === null) return <Redirect href="/community/choose-username" />;
  return (
    <Drawer
      drawerContent={(props) => <CommunityMenu {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: "front",
        drawerStyle: { backgroundColor: palette.char, width: "75%" },
        sceneStyle: { backgroundColor: palette.char },
        overlayColor: withAlpha("#000000", 0.6),
        // Only from the feed, so the edge swipe never fights going back or moving a zoomed photo.
        swipeEnabled: segments.at(-1) === "(main)",
      }}
    >
      <Drawer.Screen name="(main)" />
    </Drawer>
  );
}
