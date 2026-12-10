import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { TARGET_CATEGORY_LABELS, type TargetCategory } from "@/shared/targets";
import { palette, withAlpha } from "@/shared/theme";

const CATEGORIES: TargetCategory[] = ["galaxy", "nebula", "planetary_nebula", "cluster"];

type Props = {
  category: TargetCategory | null;
  onCategoryChange: (category: TargetCategory | null) => void;
  equipment: string;
  onEquipmentChange: (text: string) => void;
};

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={6}
      className={`rounded-full px-4 py-2 active:opacity-70 ${selected ? "bg-cream" : "border border-white/25"}`}
    >
      <Text className={`text-xs leading-4 ${selected ? "text-ink" : "text-white/70"} font-semibold`}>
        {label}
      </Text>
    </Pressable>
  );
}

export function FeedFilterBar({ category, onCategoryChange, equipment, onEquipmentChange }: Props) {
  return (
    <View className="gap-3 pb-5 pt-1">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4">
        <Chip label="All" selected={category === null} onPress={() => onCategoryChange(null)} />
        {CATEGORIES.map((item) => (
          <Chip
            key={item}
            label={TARGET_CATEGORY_LABELS[item]}
            selected={category === item}
            onPress={() => onCategoryChange(category === item ? null : item)}
          />
        ))}
      </ScrollView>
      <TextInput
        value={equipment}
        onChangeText={onEquipmentChange}
        placeholder="Filter by equipment, e.g. Redcat or 533MC"
        placeholderTextColor={withAlpha(palette.white, 0.5)}
        selectionColor={palette.cream}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Filter by equipment"
        className="mx-4 rounded-full border border-white/25 px-4 py-2.5 text-[15px] text-white"
      />
    </View>
  );
}
