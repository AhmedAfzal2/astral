import { Pressable, View } from "react-native";

import { withAlpha, palette } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { Forecast, Hour } from "../../api/types";
import { hourLabel } from "../format";
import { inBestWindow, nightHours } from "../forecastView";

type Props = {
  forecast: Forecast;
  selected: string | null;
  onSelect: (time: string | null) => void;
};

const BAR_MAX = 96;

/**
 * One bar per night hour: chance of usable sky (clear or thin high cloud).
 * Cream = best window, faint = other hours, shaded column = twilight (not fully dark),
 * line underneath = Moon above the horizon. Tap a bar for that hour's details.
 */
export function HourGraph({ forecast, selected, onSelect }: Props) {
  const hours = nightHours(forecast);
  if (hours.length === 0) {
    return (
      <AppText variant="caption" tone="faint" className="mt-2">
        No night hours in this forecast.
      </AppText>
    );
  }

  return (
    <View className="mt-3">
      <View className="flex-row gap-1" style={{ height: BAR_MAX + 18 }}>
        {hours.map((h) => (
          <Bar
            key={h.time}
            hour={h}
            best={inBestWindow(forecast, h)}
            selected={h.time === selected}
            onPress={() => onSelect(h.time === selected ? null : h.time)}
          />
        ))}
      </View>
      <View className="mt-1 flex-row gap-1">
        {hours.map((h) => (
          <AppText key={h.time} variant="caption" tone="faint" className="flex-1 text-center text-[10px]">
            {hourLabel(h.time)}
          </AppText>
        ))}
      </View>
      <View className="mt-1.5 flex-row gap-1">
        {hours.map((h) => (
          <View
            key={h.time}
            className="h-1 flex-1 rounded-full"
            style={{ backgroundColor: h.moon_alt_deg > 0 ? withAlpha(palette.cream, 0.4) : "transparent" }}
          />
        ))}
      </View>
      <AppText variant="caption" tone="faint" className="mt-1.5">
        Line = Moon up · shaded = twilight · tap a bar for details
      </AppText>
    </View>
  );
}

function Bar({ hour, best, selected, onPress }: { hour: Hour; best: boolean; selected: boolean; onPress: () => void }) {
  const pct = Math.round(hour.p_usable * 100);
  const height = Math.max(4, (pct / 100) * BAR_MAX);
  const color = best ? palette.cream : withAlpha(palette.cream, 0.22);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${hourLabel(hour.time)}:00, ${pct} percent usable sky${best ? ", best window" : ""}`}
      className="flex-1 items-center justify-end rounded-md"
      style={{
        backgroundColor: hour.dark ? "transparent" : withAlpha(palette.cream, 0.05),
        borderWidth: selected ? 1 : 0,
        borderColor: withAlpha(palette.cream, 0.6),
      }}
      hitSlop={{ top: 8, bottom: 8 }}
    >
      <AppText variant="caption" tone={best ? "primary" : "faint"} className="mb-0.5 text-[10px]">
        {pct}
      </AppText>
      <View className="w-full rounded-t-[5px] rounded-b-[2px]" style={{ height, backgroundColor: color }} />
    </Pressable>
  );
}
