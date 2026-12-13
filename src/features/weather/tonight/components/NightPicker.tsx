import { View } from "react-native";

import { AppText, Pill } from "@/shared/ui";

import { type NightRef, nightLabel } from "../nights";

type Props = {
  nights: NightRef[];
  selected: number;
  onSelect: (index: number) => void;
  /** Rating colour per night, once its forecast has loaded. */
  dotColors?: (string | undefined)[];
};

/** Tonight / next nights switcher. Everything below it follows the selected night. */
export function NightPicker({ nights, selected, onSelect, dotColors }: Props) {
  return (
    <View className="flex-row gap-2" accessibilityRole="tablist">
      {nights.map((night, i) => {
        const isSelected = i === selected;
        const label = nightLabel(night);
        const dot = dotColors?.[i];
        return (
          <Pill
            key={night.iso}
            selected={isSelected}
            onPress={() => onSelect(i)}
            accessibilityLabel={label}
            className="flex-1"
          >
            <AppText variant="body" tone={isSelected ? "inverse" : "muted"} className="font-semibold">
              {label}
            </AppText>
            {dot && <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dot }} />}
          </Pill>
        );
      })}
    </View>
  );
}
