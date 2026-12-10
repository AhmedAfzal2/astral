import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { TARGET_CATEGORY_LABELS, type TargetCategory } from "@/shared/targets";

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
      className={`rounded-full border px-4 py-2 ${selected ? "border-indigo-600 bg-indigo-600" : "border-zinc-300 bg-white"}`}
    >
      <Text className={`text-sm font-medium ${selected ? "text-white" : "text-zinc-700"}`}>{label}</Text>
    </Pressable>
  );
}

export function FeedFilterBar({ category, onCategoryChange, equipment, onEquipmentChange }: Props) {
  return (
    <View className="gap-3 border-b border-zinc-200 bg-white py-3">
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
        placeholderTextColor="#a1a1aa"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Filter by equipment"
        className="mx-4 rounded-xl border border-zinc-300 px-4 py-2 text-base text-zinc-900"
      />
    </View>
  );
}
