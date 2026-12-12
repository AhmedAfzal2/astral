import { Stack } from "expo-router";

import { TargetsLabScreen } from "@/features/weather";

/** Dev route: try target search + tonight's visibility. Deep link `.../--/targets-lab`. */
export default function TargetsLabRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TargetsLabScreen />
    </>
  );
}
