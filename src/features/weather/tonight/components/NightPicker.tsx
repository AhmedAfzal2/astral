import { View } from "react-native";

import { AppText, Pill } from "@/shared/ui";

import { nightLabel } from "../nights";

type Props = {
  nights: Date[];
  selected: number;
  onSelect: (index: number) => void;
  /** Rating colour per night (filled in step 2 from the forecast). */
  dotColors?: (string | undefined)[];
};

/** Tonight / next nights switcher. Everything below it follows the selected night. */
export function NightPicker({ nights, selected, onSelect, dotColors }: Props) {
  return (
    <View className="flex-row gap-2" accessibilityRole="tablist">
      {nights.map((night, i) => {
        const isSelected = i === selected;
        const label = nightLabel(night, i);
        const dot = dotColors?.[i];
        return (
          <Pill
            key={night.toISOString()}
            selected={isSelected}
            onPress={() => onSelect(i)}
            accessibilityLabel={label}
            className="flex-1"
          >
            <AppText variant="caption" tone={isSelected ? "inverse" : "muted"} className="font-semibold">
              {label}
            </AppText>
            {dot && <View className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} />}
          </Pill>
        );
      })}
    </View>
  );
}
