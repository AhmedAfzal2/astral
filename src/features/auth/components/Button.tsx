import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { palette } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";

type Props = {
  title: string;
  onPress: () => void;
  /** Shows a spinner and blocks presses while a request is running. */
  busy?: boolean;
  disabled?: boolean;
  /** "link" is cream text, "quiet" is grey text for the less important choice. */
  variant?: "primary" | "link" | "quiet";
};

export function Button({ title, onPress, busy = false, disabled = false, variant = "primary" }: Props) {
  const inactive = busy || disabled;
  if (variant !== "primary") {
    const color = inactive ? "text-white/40" : variant === "link" ? "text-cream" : "text-white/70";
    return (
      <View className="overflow-hidden rounded-[12px]">
        <Pressable
          onPress={onPress}
          disabled={inactive}
          accessibilityRole="button"
          android_ripple={ripple.row}
          className="min-h-[48px] items-center justify-center px-[8px] ios:active:opacity-70"
        >
          <Text className={`text-body font-medium ${color}`}>{title}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View className="overflow-hidden rounded-[12px]">
      <Pressable
        onPress={onPress}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy }}
        android_ripple={ripple.button}
        className={`min-h-[48px] items-center justify-center px-[16px] ios:active:opacity-70 ${inactive ? "bg-cream/40" : "bg-cream"}`}
      >
        {busy ? <ActivityIndicator color={palette.ink} /> : <Text className="text-body font-semibold text-ink">{title}</Text>}
      </Pressable>
    </View>
  );
}
