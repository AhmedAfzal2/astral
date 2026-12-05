import { Text, View } from "react-native";

const STYLES = {
  error: { box: "border-red-200 bg-red-50", text: "text-red-700" },
  info: { box: "border-indigo-200 bg-indigo-50", text: "text-indigo-700" },
} as const;

/** A message above or below a form: an error, or information such as "we sent you a code". */
export function FormMessage({ message, kind = "error" }: { message: string | null; kind?: "error" | "info" }) {
  if (!message) return null;
  return (
    <View className={`rounded-xl border p-3 ${STYLES[kind].box}`} accessibilityLiveRegion="polite">
      <Text className={`text-sm ${STYLES[kind].text}`}>{message}</Text>
    </View>
  );
}
