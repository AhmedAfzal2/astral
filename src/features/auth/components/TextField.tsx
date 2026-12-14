import { Text, TextInput, type TextInputProps, View } from "react-native";
import { palette, withAlpha } from "@/shared/theme";

export type FieldHint = { text: string; tone: "neutral" | "success" | "error" };

const HINT_COLORS = { neutral: "text-white/50", success: "text-green-300", error: "text-red-300" } as const;

type Props = TextInputProps & {
  label: string;
  error?: string | null;
  /** Live feedback under the field (e.g. "username available"); an error takes its place. */
  hint?: FieldHint | null;
};

export function TextField({ label, error, hint, ...input }: Props) {
  const message: FieldHint | null = error ? { text: error, tone: "error" } : (hint ?? null);
  return (
    <View className="gap-[6px]">
      <Text className="text-label font-medium text-white/80">{label}</Text>
      <TextInput
        className={`rounded-[12px] border px-[14px] py-[10px] text-body text-white ${
          message?.tone === "error" ? "border-red-400" : message?.tone === "success" ? "border-green-400" : "border-white/25"
        }`}
        placeholderTextColor={withAlpha(palette.white, 0.5)}
        selectionColor={palette.cream}
        accessibilityLabel={label}
        {...input}
      />
      {message ? (
        <Text className={`text-label ${HINT_COLORS[message.tone]}`} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
