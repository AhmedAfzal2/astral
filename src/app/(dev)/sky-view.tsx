import { Stack } from "expo-router";
import { SkyViewScreen } from "@/features/framing/sky-view";

/** Dev route: open with the deep link `.../--/sky-view` (Expo Go) or `astral://sky-view`. */
export default function SkyViewRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SkyViewScreen />
    </>
  );
}
