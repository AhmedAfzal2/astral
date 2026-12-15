import { Text, View } from "react-native";

const STYLES = {
  error: { box: "border-red-400/40 bg-red-500/15", text: "text-red-300" },
  info: { box: "border-white/25 bg-white/10", text: "text-cream" },
} as const;

/** A message above or below a form: an error, or information such as "we sent you a code". */
export function FormMessage({ message, kind = "error" }: { message: string | null; kind?: "error" | "info" }) {
  if (!message) return null;
  return (
    <View className={`rounded-[12px] border p-[12px] ${STYLES[kind].box}`} accessibilityLiveRegion="polite">
      <Text className={`text-label ${STYLES[kind].text}`}>{message}</Text>
    </View>
  );
}
