import { ChevronDown, MapPin, RefreshCw } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { WeatherPlace } from "../../location/useWeatherPlace";
import { greetingFor } from "../../sky";
import { coords } from "../format";

type Props = {
  place: WeatherPlace;
  now: Date;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Tap on the place opens the place picker. */
  onChoosePlace?: () => void;
};

function placeTitle(place: WeatherPlace): string {
  if (place.status === "locating") return "Finding your location…";
  if (place.status === "default") return `${place.name} (default)`;
  return place.name ?? "Your location";
}

/** Top of the header: pin beside place name + exact coordinates, refresh, greeting. */
export function HeaderGreeting({ place, now, onRefresh, refreshing = false, onChoosePlace }: Props) {
  const insets = useSafeAreaInsets();
  const day = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const accuracy = place.accuracyM != null ? ` · ±${Math.round(place.accuracyM)} m` : "";
  const second =
    place.status === "gps"
      ? `${coords(place.latitude, place.longitude)}${accuracy}`
      : place.status === "chosen"
        ? `${coords(place.latitude, place.longitude)} · chosen place`
        : place.status === "default"
          ? "Location off: tap to choose a place"
          : " ";

  return (
    <View className="px-6" style={{ paddingTop: insets.top + 10 }}>
      <View className="flex-row items-center">
        {/* The pin is as tall as both lines, so it lines up with the name and coordinates.
            The whole block is one button that opens the place picker. */}
        <Pressable
          onPress={onChoosePlace}
          disabled={!onChoosePlace}
          className="flex-1 flex-row items-center gap-3 active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={`Location: ${placeTitle(place)}. Tap to choose another place`}
          hitSlop={8}
        >
          <MapPin size={40} color={palette.cream} strokeWidth={1.8} />
          <View className="flex-1">
            <View className="flex-row items-center gap-1">
              <AppText variant="heading" className="flex-shrink" numberOfLines={1}>
                {placeTitle(place)}
              </AppText>
              {onChoosePlace && <ChevronDown size={22} color={palette.cream} opacity={0.8} />}
            </View>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {second}
            </AppText>
          </View>
        </Pressable>
        {onRefresh && (
          <Pressable
            onPress={onRefresh}
            disabled={refreshing}
            accessibilityRole="button"
            accessibilityLabel="Refresh forecast"
            hitSlop={14}
            className="ml-3 h-12 w-12 items-center justify-center rounded-full bg-ink/50 active:opacity-60"
          >
            <RefreshCw size={22} color={palette.cream} opacity={refreshing ? 0.35 : 0.9} />
          </Pressable>
        )}
      </View>
      <AppText variant="body" tone="muted" className="mt-4">
        {greetingFor(now)} · {day}
      </AppText>
    </View>
  );
}
