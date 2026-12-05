import { Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { signOut, useAuth } from "@/shared/auth";

/** Placeholder until the feed is built: shows who is signed in. */
export function CommunityHomeScreen() {
  const { state } = useAuth();
  const profile = state.status === "signedIn" && state.profile.status === "loaded" ? state.profile.profile : null;
  return (
    <View className="flex-1 justify-center gap-6 bg-white p-6">
      <Text className="text-3xl font-bold text-zinc-900">Community</Text>
      <Text className="text-base text-zinc-600">
        Signed in as @{profile?.username}
        {state.status === "signedIn" ? ` (${state.session.user.email})` : ""}
      </Text>
      <Button title="Sign out" onPress={() => signOut()} />
    </View>
  );
}
