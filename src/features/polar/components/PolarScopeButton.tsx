import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Floating button in the top-right corner that opens the polar scope screen. */
export function PolarScopeButton() {
  const insets = useSafeAreaInsets();

  return (
    <Pressable
      onPress={() => router.push("/polar-scope")}
      accessibilityRole="button"
      className="absolute right-4 rounded-full bg-ink px-4 py-2.5 active:opacity-70"
      style={{ top: insets.top + 12 }}
    >
      <Text className="font-semibold text-cream">Polar scope</Text>
    </Pressable>
  );
}
