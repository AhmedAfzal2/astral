import { Pressable, Text } from "react-native";
import { ripple } from "@/shared/theme/ripple";

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Shares the row's width equally with the other tabs. */
  even?: boolean;
};

/** A plain text tab with a line under the selected one. Put it in a View with accessibilityRole="tablist". */
export function TextTab({ label, selected, onPress, even = false }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      android_ripple={ripple.row}
      className={`h-[48px] justify-end border-b-2 pb-[6px] ios:active:opacity-70 ${even ? "flex-1 items-center" : ""} ${selected ? "border-cream" : "border-transparent"}`}
    >
      <Text className={`text-body ${selected ? "font-semibold text-white" : "text-white/70"}`}>{label}</Text>
    </Pressable>
  );
}
