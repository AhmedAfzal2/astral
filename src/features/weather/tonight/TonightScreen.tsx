import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { useNow } from "@/shared/hooks/useNow";
import { AppText, Card } from "@/shared/ui";

import { WEATHER_CONFIG } from "../config";
import { useWeatherPlace } from "../location/useWeatherPlace";
import { SkyHeader } from "../sky";
import { HeaderGreeting } from "./components/HeaderGreeting";
import { NightPicker } from "./components/NightPicker";
import { upcomingNights } from "./nights";

/**
 * Weather tab home. Step 1: the frame (sky header, night picker, placeholder cards).
 * Step 2 fills in the prediction, the hour-by-hour graph and "Why this rating?".
 */
export function TonightScreen() {
  const place = useWeatherPlace();
  const now = useNow(WEATHER_CONFIG.skyRefreshMs);
  const nights = upcomingNights(now, WEATHER_CONFIG.nightsAhead + 1); // 3 dates: cheap
  const [selectedNight, setSelectedNight] = useState(0);

  return (
    <View className="flex-1 bg-char">
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="pb-10">
        <SkyHeader latitude={place.latitude} longitude={place.longitude} elevation={place.elevation}>
          <HeaderGreeting place={place} now={now} />
        </SkyHeader>

        <View className="-mt-7 gap-3 rounded-t-[28px] bg-char px-4 pt-4">
          <NightPicker nights={nights} selected={selectedNight} onSelect={setSelectedNight} />

          <Card>
            <AppText variant="title">Hour by hour</AppText>
            <AppText variant="caption" tone="faint" className="mt-1">
              The forecast graph arrives in step 2.
            </AppText>
          </Card>

          <Card>
            <AppText variant="caption" tone="faint">
              Your target
            </AppText>
            <AppText variant="title" className="mt-1">
              Choose a target
            </AppText>
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}
