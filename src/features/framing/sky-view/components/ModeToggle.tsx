import { Pressable, Text } from "react-native";

export type SkyViewMode = "sensors" | "manual";

/**
 * Stellarium-style sensor button. Highlighted = the view follows the phone.
 * Tap to turn sensor control on or off (dragging also turns it off).
 */
export function ModeToggle({ mode, onChange }: { mode: SkyViewMode; onChange: (mode: SkyViewMode) => void }) {
  const sensorsOn = mode === "sensors";
  return (
    <Pressable
      onPress={() => onChange(sensorsOn ? "manual" : "sensors")}
      className={`absolute top-14 left-4 px-4 py-2 rounded-full ${sensorsOn ? "bg-red-900" : "bg-black/70"}`}
    >
      <Text className={sensorsOn ? "text-red-200 font-bold" : "text-red-700"}>
        {sensorsOn ? "◉ Sensors on" : "○ Sensors off"}
      </Text>
    </Pressable>
  );
}
