import { Stack } from "expo-router";

import { ChooseTargetScreen } from "@/features/weather";

/** Target chooser (opens from the Weather tab). Params: night, lat, lon, elev. */
export default function ChooseTargetRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false, presentation: "modal", animation: "slide_from_bottom" }} />
      <ChooseTargetScreen />
    </>
  );
}
