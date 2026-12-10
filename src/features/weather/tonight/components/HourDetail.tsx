import { X } from "lucide-react-native";
import { Pressable, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { Forecast, Hour } from "../../api/types";
import { eventsInHour, hazeWord } from "../forecastView";
import { clock, pct } from "../format";
import { EVENT_ICONS } from "./eventIcons";

type Props = { forecast: Forecast; hour: Hour; onClose: () => void };

/** The few numbers that matter for one hour, plus any night events in it. Closable. */
export function HourDetail({ forecast, hour, onClose }: Props) {
  const i = hour.inputs;
  const events = eventsInHour(forecast, hour.time);
  const rows: [string, string | null][] = [
    [
      "Sky",
      `clear ${pct(hour.sky.clear)} · thin high cloud ${pct(hour.sky.thin_high)} · cloudy ${pct(hour.sky.blocked)}`,
    ],
    // 0..100 score for how good the sky itself is (Moon, haze, steadiness, dew), as if
    // there were no clouds. Only given for fully dark hours.
    [
      "Sky quality (if clouds clear)",
      hour.quality == null ? null : `${Math.round(hour.quality)}/100`,
    ],
    [
      "Humidity",
      i.relative_humidity == null
        ? null
        : `${Math.round(i.relative_humidity)}%`,
    ],
    ["Wind", i.wind_kmh == null ? null : `${Math.round(i.wind_kmh)} km/h`],
    ["Haze", hazeWord(i.aerosol_optical_depth)],
    [
      "Moon",
      hour.moon_alt_deg > 0
        ? `${Math.round(hour.moon_alt_deg)}° up, ${pct(hour.moon_illumination)} lit`
        : "Below the horizon",
    ],
  ];

  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      className="mt-3 rounded-2xl bg-char p-3"
    >
      <View className="mb-1 flex-row items-center justify-between">
        <AppText variant="title" className="text-sm">
          {clock(hour.time)}
        </AppText>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close hour details"
          hitSlop={12}
          className="h-7 w-7 items-center justify-center rounded-full active:opacity-60"
          style={{ backgroundColor: withAlpha(palette.cream, 0.08) }}
        >
          <X size={14} color={palette.cream} />
        </Pressable>
      </View>

      {events.map((e) => {
        const Icon = EVENT_ICONS[e.icon];
        return (
          <View key={e.label} className="flex-row items-center gap-2 py-0.5">
            <Icon size={13} color={palette.cream} />
            <AppText variant="caption">
              {e.label} at {clock(e.time)}
            </AppText>
          </View>
        );
      })}

      {rows
        .filter((r): r is [string, string] => r[1] != null)
        .map(([k, v]) => (
          <View key={k} className="flex-row justify-between gap-3 py-0.5">
            <AppText variant="caption" tone="faint">
              {k}
            </AppText>
            <AppText
              variant="caption"
              tone="muted"
              className="flex-shrink text-right"
            >
              {v}
            </AppText>
          </View>
        ))}
    </Animated.View>
  );
}
