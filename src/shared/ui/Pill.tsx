import type { ReactNode } from "react";
import { Pressable } from "react-native";

type Props = {
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  children: ReactNode;
  className?: string;
};

/**
 * Selectable rounded button (night picker, filter chips).
 * At least 44 pt tall so it's easy to hit, and it tells screen readers whether it's selected.
 */
export function Pill({ selected, onPress, accessibilityLabel, children, className }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={4}
      className={`min-h-11 flex-row items-center justify-between rounded-2xl px-3 active:opacity-70 ${
        selected ? "bg-cream" : "bg-ink"
      } ${className ?? ""}`}
    >
      {children}
    </Pressable>
  );
}
