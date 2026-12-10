import { Settings } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { WeatherPlace } from "../../location/useWeatherPlace";
import { greetingFor } from "../../sky";

type Props = { place: WeatherPlace; now: Date; onOpenSettings?: () => void };

/** Top line of the header: place and date, greeting, settings button. */
export function HeaderGreeting({ place, now, onOpenSettings }: Props) {
  const insets = useSafeAreaInsets();
  const where =
    place.source === "default"
      ? `${place.name} (default)`
      : (place.name ?? `${place.latitude.toFixed(2)}°, ${place.longitude.toFixed(2)}°`);
  const day = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  return (
    <View className="px-6" style={{ paddingTop: insets.top + 12 }}>
      <View className="flex-row items-center justify-between">
        <AppText variant="caption" tone="muted">
          {where} · {day}
        </AppText>
        {onOpenSettings && (
          <Pressable
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={12}
            className="active:opacity-60"
          >
            <Settings size={18} color={palette.cream} />
          </Pressable>
        )}
      </View>
      <AppText variant="title" className="mt-3 text-2xl">
        {greetingFor(now)}
      </AppText>
    </View>
  );
}
