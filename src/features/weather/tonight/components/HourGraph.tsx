import { Pressable, View } from "react-native";

import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { Forecast, Hour } from "../../api/types";
import { eventsInHour, inBestWindow, nightHours } from "../forecastView";
import { clock, hourLabel } from "../format";
import { EVENT_ICONS } from "./eventIcons";

type Props = {
  forecast: Forecast;
  selected: string | null;
  onSelect: (time: string | null) => void;
};

const BAR_MAX = 90;

/**
 * One bar per night hour: chance of usable sky (clear or thin high cloud).
 * Cream bars = best window (named above the graph). Icons above the bars mark night events
 * (sunset, darkness, Moon, dawn); tap an hour for its details. Line under = Moon up,
 * shaded column = twilight.
 */
export function HourGraph({ forecast, selected, onSelect }: Props) {
  const hours = nightHours(forecast);
  const win = forecast.summary.best_window;
  if (hours.length === 0) {
    return (
      <AppText variant="caption" tone="faint" className="mt-2">
        No night hours in this forecast.
      </AppText>
    );
  }

  return (
    <View className="mt-2">
      <View className="flex-row items-center gap-2">
        <View
          className="h-2.5 w-2.5 rounded-sm"
          style={{
            backgroundColor: win
              ? palette.cream
              : withAlpha(palette.cream, 0.22),
          }}
        />
        <AppText variant="caption" tone={win ? "primary" : "faint"}>
          {win
            ? `Best window ${clock(win.start)}–${clock(win.end)}`
            : "No usable window tonight"}
        </AppText>
      </View>

      {/* Event icons, one row above the bars */}
      <View className="mt-3 flex-row gap-1">
        {hours.map((h) => {
          const ev = eventsInHour(forecast, h.time)[0];
          const Icon = ev ? EVENT_ICONS[ev.icon] : null;
          return (
            <View key={h.time} className="h-4 flex-1 items-center">
              {Icon && (
                <Icon size={13} color={withAlpha(palette.cream, 0.75)} />
              )}
            </View>
          );
        })}
      </View>

      <View className="mt-1 flex-row gap-1" style={{ height: BAR_MAX + 16 }}>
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
          <AppText
            key={h.time}
            variant="caption"
            tone="faint"
            className="flex-1 text-center text-[10px]"
          >
            {hourLabel(h.time)}
          </AppText>
        ))}
      </View>
      <View className="mt-1.5 flex-row gap-1">
        {hours.map((h) => (
          <View
            key={h.time}
            className="h-1 flex-1 rounded-full"
            style={{
              backgroundColor:
                h.moon_alt_deg > 0
                  ? withAlpha(palette.cream, 0.4)
                  : "transparent",
            }}
          />
        ))}
      </View>
      <AppText variant="caption" tone="faint" className="mt-1.5">
        Tap an hour for details
      </AppText>
    </View>
  );
}

function Bar({
  hour,
  best,
  selected,
  onPress,
}: {
  hour: Hour;
  best: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const pct = Math.round(hour.p_usable * 100);
  const height = Math.max(3, (pct / 100) * BAR_MAX);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${hourLabel(hour.time)}:00, ${pct} percent usable sky${best ? ", best window" : ""}`}
      className="flex-1 items-center justify-end rounded-md"
      style={{
        backgroundColor: selected
          ? withAlpha(palette.cream, 0.12)
          : hour.dark
            ? "transparent"
            : withAlpha(palette.cream, 0.04),
      }}
      hitSlop={{ top: 8, bottom: 8 }}
    >
      <AppText
        variant="caption"
        tone={best || selected ? "primary" : "faint"}
        className="mb-0.5 text-[10px]"
      >
        {pct}
      </AppText>
      <View
        className="w-full rounded-t-[5px] rounded-b-[2px]"
        style={{
          height,
          backgroundColor: best
            ? palette.cream
            : withAlpha(palette.cream, 0.22),
        }}
      />
    </Pressable>
  );
}
