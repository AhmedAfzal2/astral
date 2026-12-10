import { MapPin, RefreshCw } from "lucide-react-native";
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
};

function placeTitle(place: WeatherPlace): string {
  if (place.status === "locating") return "Finding your location…";
  if (place.status === "default") return `${place.name} (default)`;
  return place.name ?? "Your location";
}

/** Top of the header: pin beside place name + exact coordinates, refresh, greeting. */
export function HeaderGreeting({
  place,
  now,
  onRefresh,
  refreshing = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const day = now.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const accuracy =
    place.accuracyM != null ? ` · ±${Math.round(place.accuracyM)} m` : "";
  const second =
    place.status === "gps"
      ? `${coords(place.latitude, place.longitude)}${accuracy}`
      : place.status === "default"
        ? "Location off: using the default place"
        : " ";

  return (
    <View className="px-6" style={{ paddingTop: insets.top + 10 }}>
      <View className="flex-row items-center">
        {/* The pin is as tall as both lines, so it lines up with the name and coordinates. */}
        <View
          className="flex-1 flex-row items-center gap-3"
          accessible
          accessibilityLabel={`Location: ${placeTitle(place)}`}
        >
          <MapPin size={34} color={palette.cream} strokeWidth={1.8} />
          <View className="flex-1">
            <AppText
              variant="title"
              className="text-[17px] leading-6"
              numberOfLines={1}
            >
              {placeTitle(place)}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {second}
            </AppText>
          </View>
        </View>
        {onRefresh && (
          <Pressable
            onPress={onRefresh}
            disabled={refreshing}
            accessibilityRole="button"
            accessibilityLabel="Refresh forecast"
            hitSlop={14}
            className="ml-3 h-10 w-10 items-center justify-center rounded-full bg-ink/50 active:opacity-60"
          >
            <RefreshCw
              size={18}
              color={palette.cream}
              opacity={refreshing ? 0.35 : 0.9}
            />
          </Pressable>
        )}
      </View>
      <AppText variant="caption" tone="muted" className="mt-4">
        {greetingFor(now)} · {day}
      </AppText>
    </View>
  );
}
