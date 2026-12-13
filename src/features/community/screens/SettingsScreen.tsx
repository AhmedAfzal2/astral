import { router, Stack } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { FormMessage } from "@/features/auth/components";
import { signOut, useAuth } from "@/shared/auth";

function Row({ title, onPress, tone = "normal" }: { title: string; onPress: () => void; tone?: "normal" | "danger" }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center justify-between bg-char px-4 py-4">
      <Text className={`text-base ${tone === "danger" ? "text-red-300" : "text-white"}`}>{title}</Text>
      {tone === "normal" ? <Text className="text-lg text-white/40">›</Text> : null}
    </Pressable>
  );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      {title ? <Text className="px-4 text-sm font-medium uppercase text-white/50">{title}</Text> : null}
      <View className="overflow-hidden border-y border-white/10">{children}</View>
    </View>
  );
}

/** Your account, the password, information about the app, and signing out. */
export function SettingsScreen() {
  const { state } = useAuth();
  const email = state.status === "signedIn" ? (state.session.user.email ?? "") : "";
  const [message, setMessage] = useState<string | null>(null);

  const leave = async () => {
    setMessage(null);
    const result = await signOut();
    if (!result.ok) setMessage(result.message);
  };

  return (
    <ScrollView className="flex-1 bg-char" contentContainerClassName="gap-6 py-6">
      <Stack.Screen options={{ title: "Settings" }} />
      <Section title="Account">
        <View className="bg-char px-4 py-4">
          <Text className="text-sm text-white/50">Signed in as</Text>
          <Text className="text-base text-white" selectable>
            {email}
          </Text>
        </View>
        <View className="h-px bg-white/10" />
        <Row title="Edit profile" onPress={() => router.push("/community/edit-profile")} />
        <View className="h-px bg-white/10" />
        <Row title="Change password" onPress={() => router.push("/community/change-password")} />
      </Section>
      <Section>
        <Row title="About Astral" onPress={() => router.push("/community/about")} />
      </Section>
      <Section>
        <Row title="Sign out" tone="danger" onPress={leave} />
      </Section>
      <View className="px-4">
        <FormMessage message={message} />
      </View>
    </ScrollView>
  );
}
