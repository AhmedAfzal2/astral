import { router, Stack } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { FormMessage } from "@/features/auth/components";
import { signOut, useAuth } from "@/shared/auth";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";
import { Avatar } from "../components/Avatar";

function Row({ title, onPress, tone = "normal" }: { title: string; onPress: () => void; tone?: "normal" | "danger" }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={ripple.row}
      className="min-h-[52px] flex-row items-center justify-between border-b border-white/10 px-[16px] ios:active:bg-white/5"
    >
      <Text className={`text-body ${tone === "danger" ? "text-red-300" : "text-white"}`}>{title}</Text>
      {tone === "normal" ? <ChevronRight size={18} color={withAlpha(palette.white, 0.5)} /> : null}
    </Pressable>
  );
}

/** Your account, the password, information about the app, and signing out. */
export function SettingsScreen() {
  const { state } = useAuth();
  const email = state.status === "signedIn" ? (state.session.user.email ?? "") : "";
  const profile = state.status === "signedIn" && state.profile.status === "loaded" ? state.profile.profile : null;
  const [message, setMessage] = useState<string | null>(null);

  const leave = async () => {
    setMessage(null);
    const result = await signOut();
    if (!result.ok) setMessage(result.message);
  };

  return (
    <ScrollView className="flex-1 bg-char" contentContainerClassName="pb-[32px]">
      <Stack.Screen options={{ title: "Settings" }} />
      <View className="flex-row items-center gap-[12px] px-[16px] pb-[20px] pt-[16px]">
        <Avatar path={profile?.avatar_path ?? null} username={profile?.username ?? null} size={48} />
        <View className="flex-1">
          <Text className="text-body font-semibold text-white" numberOfLines={1}>
            {profile?.username ?? ""}
          </Text>
          <Text className="text-label text-white/50" selectable>
            {email}
          </Text>
        </View>
      </View>
      <Row title="Edit profile" onPress={() => router.push("/community/edit-profile")} />
      <Row title="Change password" onPress={() => router.push("/community/change-password")} />
      <Row title="About Astral" onPress={() => router.push("/community/about")} />
      <Row title="Sign out" tone="danger" onPress={leave} />
      <View className="p-[16px]">
        <FormMessage message={message} />
      </View>
    </ScrollView>
  );
}
