import { Stack } from "expo-router";

import { SkyPreviewScreen } from "@/features/weather";

/** Dev route: open with the deep link `.../--/sky-preview` (Expo Go) or `astral://sky-preview`. */
export default function SkyPreviewRoute() {
  return (
    <>
      <Stack.Screen options={{ title: "Sky header preview" }} />
      <SkyPreviewScreen />
    </>
  );
}
