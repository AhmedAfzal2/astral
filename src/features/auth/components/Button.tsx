import { ActivityIndicator, Pressable, Text } from "react-native";
import { palette } from "@/shared/theme";

type Props = {
  title: string;
  onPress: () => void;
  /** Shows a spinner and blocks presses while a request is running. */
  busy?: boolean;
  disabled?: boolean;
  variant?: "primary" | "link";
};

export function Button({ title, onPress, busy = false, disabled = false, variant = "primary" }: Props) {
  const inactive = busy || disabled;
  if (variant === "link") {
    return (
      <Pressable onPress={onPress} disabled={inactive} accessibilityRole="button" className="items-center py-2">
        <Text className={`text-base font-medium ${inactive ? "text-white/40" : "text-cream"}`}>{title}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      className={`items-center rounded-xl py-4 ${inactive ? "bg-cream/40" : "bg-cream"}`}
    >
      {busy ? <ActivityIndicator color={palette.ink} /> : <Text className="text-base font-semibold text-ink">{title}</Text>}
    </Pressable>
  );
}
