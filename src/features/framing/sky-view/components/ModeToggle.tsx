import { Pressable, Text, View } from "react-native";

export type SkyViewMode = "sensors" | "manual";

/** Switches between phone-sensor control and finger (drag) control. */
export function ModeToggle({ mode, onChange }: { mode: SkyViewMode; onChange: (mode: SkyViewMode) => void }) {
  return (
    <View className="absolute top-14 left-4 flex-row bg-black/70 rounded-full p-1">
      {(["sensors", "manual"] as const).map((option) => {
        const active = mode === option;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            className={`px-4 py-2 rounded-full ${active ? "bg-red-900" : ""}`}
          >
            <Text className={active ? "text-red-200 font-bold" : "text-red-700"}>
              {option === "sensors" ? "Sensors" : "Manual"}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
