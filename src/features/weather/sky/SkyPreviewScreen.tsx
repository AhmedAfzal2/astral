import { ScrollView, View } from "react-native";

import { AppText } from "@/shared/ui";

import { WEATHER_CONFIG } from "../config";
import { SkyHeader } from "./SkyHeader";

const HOURS = [2, 5, 6, 7, 9, 13, 17, 18, 19, 21];

/** Dev only: the header at different times today, to check every look at once. */
export function SkyPreviewScreen() {
  const { latitude, longitude, elevation } = WEATHER_CONFIG.fallbackPlace;
  const today = new Date();
  return (
    <ScrollView className="flex-1 bg-char" contentContainerClassName="gap-3 p-3">
      {HOURS.map((h) => {
        const date = new Date(today);
        date.setHours(h, 0, 0, 0);
        return (
          <View key={h} className="overflow-hidden rounded-3xl">
            <SkyHeader latitude={latitude} longitude={longitude} elevation={elevation} date={date} height={200}>
              <AppText variant="title" className="p-4">
                {String(h).padStart(2, "0")}:00
              </AppText>
            </SkyHeader>
          </View>
        );
      })}
    </ScrollView>
  );
}
