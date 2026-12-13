import { View } from "react-native";

import { palette } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { Forecast } from "../../api/types";
import { VERDICT_STYLE } from "../forecastView";

type Props = {
  forecast: Forecast | undefined;
  loading: boolean;
  message: string | null;
  /** Tonight's dark hours have all passed. */
  over?: boolean;
};

/**
 * Fixed height, so the screen below never jumps when the night, the data or the message
 * changes.
 */
const HEIGHT = 128;

/**
 * The headline result, large on the sky: rating word in its colour and the chance that the
 * best stretch still to come stays clear. When that stretch is shows on the hour graph.
 */
export function Prediction({ forecast, loading, message, over = false }: Props) {
  if (!forecast) {
    return (
      <View className="justify-center px-6" style={{ height: HEIGHT }}>
        <AppText variant="heading" className="text-[26px] leading-8">
          {loading ? "Checking the sky…" : "No forecast yet"}
        </AppText>
        {message && (
          <AppText variant="caption" tone="muted" className="mt-1" numberOfLines={2}>
            {message}
          </AppText>
        )}
      </View>
    );
  }

  const { verdict, best_window: win, headline } = forecast.summary;
  const style = over ? { word: "Done", color: palette.cream } : VERDICT_STYLE[verdict];
  const chance = win ? Math.round(win.p_usable_window * 100) : null;

  return (
    <View
      className="justify-center px-6"
      style={{ height: HEIGHT }}
      accessible
      accessibilityLabel={`${style.word}. ${chance != null ? `${chance} percent chance of a clear window.` : headline}`}
    >
      <View className="flex-row items-center gap-2">
        <View className="h-3 w-3 rounded-full" style={{ backgroundColor: style.color }} />
        <AppText variant="overline" style={{ color: style.color }}>
          {style.word}
        </AppText>
      </View>
      {chance != null ? (
        <View className="flex-row items-end">
          <AppText variant="display">{chance}%</AppText>
          <AppText variant="heading" tone="muted" className="mb-3 ml-2">
            clear
          </AppText>
        </View>
      ) : (
        <AppText variant="heading" className="mt-2" numberOfLines={2}>
          {headline}
        </AppText>
      )}
    </View>
  );
}
