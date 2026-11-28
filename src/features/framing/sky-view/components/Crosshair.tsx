import { Text, View } from "react-native";

/** Center marker: shows exactly where the camera points. */
export function Crosshair() {
  return (
    <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
      <View className="w-12 h-12 rounded-full border-2 border-red-500" />
      <View className="absolute w-0.5 h-20 bg-red-500/60" />
      <View className="absolute h-0.5 w-20 bg-red-500/60" />
    </View>
  );
}

/** Small text panel at the bottom of the screen. */
export function Readout({ lines }: { lines: string[] }) {
  return (
    <View className="absolute bottom-10 left-4 right-4 bg-black/70 rounded-xl p-3" pointerEvents="none">
      {lines.map((line) => (
        <Text key={line} className="text-red-400 font-mono text-center">
          {line}
        </Text>
      ))}
    </View>
  );
}
