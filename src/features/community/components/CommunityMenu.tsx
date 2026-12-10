import { router } from "expo-router";
import type { DrawerContentComponentProps } from "expo-router/drawer";
import { Info, LogOut, type LucideIcon, MapPin, Settings, User } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut, useAuth } from "@/shared/auth";
import { palette, withAlpha } from "@/shared/theme";
import { openCommunity } from "../navigation";
import { Avatar } from "./Avatar";

function MenuItem({ icon: Icon, title, onPress, danger = false }: { icon: LucideIcon; title: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center gap-5 px-6 py-4 active:bg-white/5">
      <Icon size={22} color={danger ? "#fca5a5" : withAlpha(palette.white, 0.8)} />
      <Text className={`text-base ${danger ? "text-red-300" : "text-white"}`}>{title}</Text>
    </Pressable>
  );
}

/** The side menu: your profile at the top, then the community's other pages. */
export function CommunityMenu({ navigation }: DrawerContentComponentProps) {
  const { state } = useAuth();
  const insets = useSafeAreaInsets();
  const [signOutError, setSignOutError] = useState<string | null>(null);
  if (state.status !== "signedIn") return null;
  const userId = state.session.user.id;
  const profile = state.profile.status === "loaded" ? state.profile.profile : null;

  const go = (open: () => void) => {
    navigation.closeDrawer();
    open();
  };

  const leave = async () => {
    setSignOutError(null);
    const result = await signOut();
    if (!result.ok) setSignOutError(result.message);
  };

  return (
    <ScrollView className="flex-1 bg-char" contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}>
      <Pressable
        onPress={() => go(() => openCommunity.user(userId))}
        accessibilityRole="button"
        accessibilityLabel="Open your profile"
        className="flex-row items-center gap-4 px-6 pb-6 active:opacity-70"
      >
        <Avatar path={profile?.avatar_path ?? null} username={profile?.username ?? null} size={56} />
        <View className="flex-1">
          <Text className="text-lg font-semibold text-white" numberOfLines={1}>
            {profile?.username ?? ""}
          </Text>
          <Text className="text-sm text-white/50" numberOfLines={1}>
            {state.session.user.email}
          </Text>
        </View>
      </Pressable>

      <View className="mx-6 mb-2 h-px bg-white/15" />

      <MenuItem icon={User} title="Profile" onPress={() => go(() => openCommunity.user(userId))} />
      <MenuItem icon={MapPin} title="Nearby" onPress={() => go(() => router.push("/community/nearby"))} />
      <MenuItem icon={Settings} title="Settings" onPress={() => go(() => router.push("/community/settings"))} />
      <MenuItem icon={Info} title="About Astral" onPress={() => go(() => router.push("/community/about"))} />

      <View className="mx-6 my-2 h-px bg-white/15" />

      <MenuItem icon={LogOut} title="Sign out" onPress={leave} danger />
      {signOutError ? <Text className="px-6 text-sm text-red-300">{signOutError}</Text> : null}
    </ScrollView>
  );
}
