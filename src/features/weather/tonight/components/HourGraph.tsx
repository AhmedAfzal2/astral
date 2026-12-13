import { useEffect, useRef } from "react";
import { Pressable, ScrollView, type ScrollViewInstance, View } from "react-native";

import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { Forecast, Hour } from "../../api/types";
import { clock, hourLabel } from "../format";
import { eventsInHour, inBestWindow, nightHours } from "../forecastView";
import { EVENT_ICONS } from "./eventIcons";

type Props = {
  forecast: Forecast;
  selected: string | null;
  onSelect: (time: string | null) => void;
  /** Tonight only: the hour containing this time is labelled "Now". */
  now?: Date;
};

/** Width of one hour (bar + gap). Big enough to read and tap; the row scrolls sideways. */
const SLOT = 58;
const BAR_W = 46;
const BAR_MAX = 140;

/**
 * One bar per night hour: the chance that the sky is clear enough to shoot.
 * Cream bars = best window. Icons above mark sunset, darkness, the Moon and dawn.
 * The row scrolls sideways and opens on the best window (or on now).
 */
export function HourGraph({ forecast, selected, onSelect, now }: Props) {
  const hours = nightHours(forecast);
  const win = forecast.summary.best_window;
  const scroll = useRef<ScrollViewInstance>(null);

  // Open on the best window, with one hour before it showing for context.
  const firstBest = hours.findIndex((h) => inBestWindow(forecast, h));
  const openAt = Math.max(0, firstBest - 1) * SLOT;
  useEffect(() => {
    const id = setTimeout(() => scroll.current?.scrollTo({ x: openAt, animated: false }), 0);
    return () => clearTimeout(id);
  }, [openAt, forecast.night]);

  if (hours.length === 0) {
    return (
      <AppText variant="caption" tone="faint" className="mt-3">
        No night hours left to show.
      </AppText>
    );
  }

  return (
    <View className="mt-3">
      <View className="flex-row items-center gap-2">
        <View
          className="h-3.5 w-3.5 rounded"
          style={{ backgroundColor: win ? palette.cream : withAlpha(palette.cream, 0.22) }}
        />
        <AppText variant="body" tone={win ? "primary" : "faint"} className="font-semibold">
          {win ? `Best: ${clock(win.start)} – ${clock(win.end)}` : "No good window"}
        </AppText>
      </View>

      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-4 mt-3"
        contentContainerStyle={{ paddingHorizontal: 16 - (SLOT - BAR_W) / 2 }}
        decelerationRate="fast"
        snapToInterval={SLOT}
      >
        {hours.map((h) => (
          <HourColumn
            key={h.time}
            hour={h}
            label={isNow(h, now) ? "Now" : hourLabel(h.time)}
            event={eventsInHour(forecast, h.time)[0]?.icon}
            best={inBestWindow(forecast, h)}
            selected={h.time === selected}
            onPress={() => onSelect(h.time === selected ? null : h.time)}
          />
        ))}
      </ScrollView>

      <Legend />
    </View>
  );
}

function isNow(h: Hour, now: Date | undefined): boolean {
  if (!now) return false;
  const t = Date.parse(h.time);
  return now.getTime() >= t && now.getTime() < t + 3_600_000;
}

type ColumnProps = {
  hour: Hour;
  label: string;
  event: keyof typeof EVENT_ICONS | undefined;
  best: boolean;
  selected: boolean;
  onPress: () => void;
};

function HourColumn({ hour, label, event, best, selected, onPress }: ColumnProps) {
  const pct = Math.round(hour.p_usable * 100);
  const height = Math.max(4, (pct / 100) * BAR_MAX);
  const Icon = event ? EVENT_ICONS[event] : null;
  const moonUp = hour.moon_alt_deg > 0;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}: ${pct} percent chance of clear sky${best ? ", best window" : ""}${moonUp ? ", Moon up" : ""}`}
      className="items-center rounded-xl py-1.5"
      style={{
        width: SLOT,
        backgroundColor: selected
          ? withAlpha(palette.cream, 0.12)
          : hour.dark
            ? "transparent"
            : withAlpha(palette.cream, 0.04),
      }}
    >
      {/* Event icon (sunset, dark, Moon, dawn) */}
      <View className="h-6 items-center justify-center">
        {Icon && <Icon size={20} color={withAlpha(palette.cream, 0.8)} />}
      </View>

      <View className="items-center justify-end" style={{ height: BAR_MAX + 26 }}>
        <AppText variant="small" tone={best || selected ? "primary" : "muted"} className="mb-1 font-semibold">
          {pct}%
        </AppText>
        <View
          className="rounded-t-lg rounded-b-sm"
          style={{ width: BAR_W, height, backgroundColor: best ? palette.cream : withAlpha(palette.cream, 0.24) }}
        />
      </View>

      <AppText variant="small" tone={best || selected ? "primary" : "muted"} className="mt-1.5" numberOfLines={1}>
        {label}
      </AppText>
      {/* Moon above the horizon this hour */}
      <View
        className="mt-1.5 h-1 rounded-full"
        style={{ width: BAR_W - 8, backgroundColor: moonUp ? withAlpha(palette.cream, 0.45) : "transparent" }}
      />
    </Pressable>
  );
}

/** Plain-words key, always visible, so nobody has to guess what the bars and lines mean. */
function Legend() {
  return (
    <View className="mt-3 gap-1">
      <AppText variant="small" tone="faint">
        Each bar is the chance the sky is clear enough to shoot. Higher is better.
      </AppText>
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
        <View className="flex-row items-center gap-1.5">
          <View className="h-3 w-3 rounded-sm" style={{ backgroundColor: palette.cream }} />
          <AppText variant="small" tone="faint">
            Best window
          </AppText>
        </View>
        <View className="flex-row items-center gap-1.5">
          <View className="h-1 w-4 rounded-full" style={{ backgroundColor: withAlpha(palette.cream, 0.45) }} />
          <AppText variant="small" tone="faint">
            Moon up
          </AppText>
        </View>
        <AppText variant="small" tone="faint">
          Swipe for more, tap a bar for details
        </AppText>
      </View>
    </View>
  );
}
