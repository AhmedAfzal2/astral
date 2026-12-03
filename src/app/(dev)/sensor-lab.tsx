import { Stack } from "expo-router";
import { SensorLabScreen } from "@/features/framing/sensors/lab";

/** Dev route: open with the deep link `.../--/sensor-lab` (Expo Go) or `astral://sensor-lab`. */
export default function SensorLabRoute() {
  return (
    <>
      <Stack.Screen options={{ title: "Sensor Lab" }} />
      <SensorLabScreen />
    </>
  );
}
