import { MapPin, Settings } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { WeatherPlace } from "../../location/useWeatherPlace";
import { greetingFor } from "../../sky";
import { coords } from "../format";

type Props = { place: WeatherPlace; now: Date; onOpenSettings?: () => void };

function placeTitle(place: WeatherPlace): string {
  if (place.status === "locating") return "Finding your location…";
  if (place.status === "default") return `${place.name} (default)`;
  return place.name ?? "Your location";
}

/** Top of the header: where (pin + name + exact coordinates), date, greeting. */
export function HeaderGreeting({ place, now, onOpenSettings }: Props) {
  const insets = useSafeAreaInsets();
  const day = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const accuracy = place.accuracyM != null ? ` · ±${Math.round(place.accuracyM)} m` : "";

  return (
    <View className="px-6" style={{ paddingTop: insets.top + 10 }}>
      <View className="flex-row items-center justify-between">
        <View
          className="flex-1 flex-row items-center gap-2"
          accessible
          accessibilityLabel={`Location: ${placeTitle(place)}`}
        >
          <MapPin size={18} color={palette.cream} strokeWidth={2.4} />
          <AppText variant="title" className="flex-shrink text-[17px]" numberOfLines={1}>
            {placeTitle(place)}
          </AppText>
        </View>
        {onOpenSettings && (
          <Pressable
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={12}
            className="ml-3 active:opacity-60"
          >
            <Settings size={18} color={palette.cream} />
          </Pressable>
        )}
      </View>
      <AppText variant="caption" tone="muted" className="ml-[26px] mt-0.5">
        {place.status === "gps" ? `${coords(place.latitude, place.longitude)}${accuracy}` : day}
      </AppText>
      <AppText variant="caption" tone="muted" className="mt-3">
        {greetingFor(now)} · {day}
      </AppText>
    </View>
  );
}
