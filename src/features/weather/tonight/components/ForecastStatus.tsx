import { RefreshCw } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { palette } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import { ago } from "../format";

type Props = {
  updatedAt: number;
  refreshing: boolean;
  error: Error | null;
  now: number;
  onRetry: () => void;
};

/** One quiet line: how old the forecast is, whether it's an offline copy, and a refresh button. */
export function ForecastStatus({ updatedAt, refreshing, error, now, onRetry }: Props) {
  let text: string;
  if (refreshing) text = "Updating…";
  else if (error && updatedAt) text = `Offline copy from ${ago(updatedAt, now)} · ${error.message}`;
  else if (error) text = error.message;
  else if (updatedAt) text = `Updated ${ago(updatedAt, now)}`;
  else text = "";

  return (
    <View className="flex-row items-center justify-between px-1">
      <AppText variant="caption" tone="faint" className="flex-1" numberOfLines={2}>
        {text}
      </AppText>
      <Pressable
        onPress={onRetry}
        disabled={refreshing}
        accessibilityRole="button"
        accessibilityLabel="Refresh forecast"
        hitSlop={12}
        className="ml-3 active:opacity-60"
      >
        <RefreshCw size={14} color={palette.cream} opacity={refreshing ? 0.3 : 0.6} />
      </Pressable>
    </View>
  );
}
