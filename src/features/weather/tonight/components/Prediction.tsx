import { View } from "react-native";

import { AppText } from "@/shared/ui";

import type { Forecast } from "../../api/types";
import { clock } from "../format";
import { VERDICT_STYLE } from "../forecastView";

type Props = { forecast: Forecast | undefined; loading: boolean; message: string | null };

/**
 * The headline result, drawn large on the sky: rating word in its colour, the chance that
 * the best window stays clear, and when that window is.
 */
export function Prediction({ forecast, loading, message }: Props) {
  if (!forecast) {
    return (
      <View className="px-6 pt-4">
        <AppText variant="title" className="text-2xl">
          {loading ? "Checking the sky…" : "No forecast yet"}
        </AppText>
        {message && (
          <AppText variant="caption" tone="muted" className="mt-1">
            {message}
          </AppText>
        )}
      </View>
    );
  }

  const { verdict, best_window: win, headline } = forecast.summary;
  const style = VERDICT_STYLE[verdict];
  const chance = win ? Math.round(win.p_usable_window * 100) : null;

  return (
    <View
      className="px-6 pt-4"
      accessible
      accessibilityLabel={`${style.word}. ${chance != null ? `${chance} percent chance of a clear window, ${clock(win!.start)} to ${clock(win!.end)}.` : ""} ${headline}`}
    >
      <View className="flex-row items-center gap-2">
        <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: style.color }} />
        <AppText variant="overline" style={{ color: style.color }}>
          {style.word}
        </AppText>
      </View>
      {chance != null ? (
        <>
          <View className="mt-1 flex-row items-end">
            <AppText variant="display">{chance}%</AppText>
            <AppText variant="title" tone="muted" className="mb-2 ml-2 text-xl">
              clear
            </AppText>
          </View>
          <AppText variant="body">
            Best window {clock(win!.start)}–{clock(win!.end)}
          </AppText>
        </>
      ) : (
        <AppText variant="title" className="mt-2 text-xl">
          {headline}
        </AppText>
      )}
    </View>
  );
}
