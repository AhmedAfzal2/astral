import { Text, TextInput, type TextInputProps, View } from "react-native";

export type FieldHint = { text: string; tone: "neutral" | "success" | "error" };

const HINT_COLORS = { neutral: "text-zinc-500", success: "text-green-700", error: "text-red-600" } as const;

type Props = TextInputProps & {
  label: string;
  error?: string | null;
  /** Live feedback under the field (e.g. "username available"); an error takes its place. */
  hint?: FieldHint | null;
};

export function TextField({ label, error, hint, ...input }: Props) {
  const message: FieldHint | null = error ? { text: error, tone: "error" } : (hint ?? null);
  return (
    <View className="gap-1">
      <Text className="text-sm font-medium text-zinc-700">{label}</Text>
      <TextInput
        className={`rounded-xl border px-4 py-3 text-base text-zinc-900 ${
          message?.tone === "error" ? "border-red-500" : message?.tone === "success" ? "border-green-600" : "border-zinc-300"
        }`}
        placeholderTextColor="#a1a1aa"
        accessibilityLabel={label}
        {...input}
      />
      {message ? (
        <Text className={`text-sm ${HINT_COLORS[message.tone]}`} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
