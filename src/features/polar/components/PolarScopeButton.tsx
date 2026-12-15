import { router } from "expo-router";
import { Pressable, Text } from "react-native";

/** Floating button in the top-right corner that opens the polar scope screen. */
export function PolarScopeButton() {
  return (
    <Pressable
      onPress={() => router.push("/polar-scope")}
      accessibilityRole="button"
      className="rounded-full bg-ink p-2 active:opacity-70"
    >
      <Text className="font-semibold text-cream text-center">Polar scope</Text>
    </Pressable>
  );
}
