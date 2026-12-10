import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import { palette } from "@/shared/theme";

/**
 * Community screens need a signed-in user (checked in community/_layout.tsx) with a username.
 * This waits for the profile, offers a retry if it can't load, and sends new users to pick a
 * username first.
 */
export default function CommunityLayout() {
  const { state, refreshProfile } = useAuth();
  if (state.status !== "signedIn" || state.profile.status === "loading") {
    return (
      <View className="flex-1 items-center justify-center bg-char">
        <ActivityIndicator color={palette.white} />
      </View>
    );
  }
  if (state.profile.status === "error") {
    return (
      <View className="flex-1 justify-center gap-4 bg-char p-6">
        <Text className="text-base text-white/70">{state.profile.message}</Text>
        <Button title="Try again" onPress={refreshProfile} />
      </View>
    );
  }
  if (state.profile.profile.username === null) return <Redirect href="/community/choose-username" />;
  return (
    <Stack
      screenOptions={{
        title: "Community",
        headerStyle: { backgroundColor: palette.char },
        headerTintColor: palette.white,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: palette.char },
      }}
    />
  );
}
