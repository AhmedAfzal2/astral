import { Stack } from "expo-router";

import { ChoosePlaceScreen } from "@/features/weather";

/** Place picker for the Weather tab (opens from the location at the top). */
export default function ChoosePlaceRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false, presentation: "modal", animation: "slide_from_bottom" }} />
      <ChoosePlaceScreen />
    </>
  );
}
