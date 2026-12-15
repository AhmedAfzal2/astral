import { Stack } from "expo-router";

import { ForecastPreviewScreen } from "@/features/weather";

/** Dev route: the Weather tab with sample data. Deep link `.../--/forecast-preview`. */
export default function ForecastPreviewRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ForecastPreviewScreen />
    </>
  );
}
