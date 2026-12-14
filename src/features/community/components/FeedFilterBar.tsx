import { X } from "lucide-react-native";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, TextField } from "@/features/auth/components";
import { TARGET_CATEGORY_LABELS, type TargetCategory } from "@/shared/targets";
import { IconButton } from "./IconButton";
import { TextTab } from "./TextTab";

const CATEGORIES: TargetCategory[] = ["galaxy", "nebula", "cluster", "planetary_nebula"];

type CategoryTabsProps = {
  category: TargetCategory | null;
  onChange: (category: TargetCategory | null) => void;
};

export function CategoryTabs({ category, onChange }: CategoryTabsProps) {
  return (
    <View className="bg-char pb-[8px]" accessibilityRole="tablist">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-[24px] px-[16px]">
        <TextTab label="All" selected={category === null} onPress={() => onChange(null)} />
        {CATEGORIES.map((item) => (
          <TextTab
            key={item}
            label={TARGET_CATEGORY_LABELS[item]}
            selected={category === item}
            onPress={() => onChange(item)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

type EquipmentFilterProps = {
  equipment: string;
  onApply: (equipment: string) => void;
  onClose: () => void;
};

/** A panel over the feed. Render it only while it is open, so it always starts from the filter in use. */
export function EquipmentFilter({ equipment, onApply, onClose }: EquipmentFilterProps) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(equipment);

  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" className="flex-1 justify-end">
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close filters"
          className="absolute inset-0 bg-black/60"
        />
        <View className="gap-[16px] rounded-t-[16px] bg-char px-[16px] pt-[8px]" style={{ paddingBottom: insets.bottom + 16 }}>
          <View className="flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-white">Filter photos</Text>
            <IconButton icon={X} edge="end" label="Close filters" onPress={onClose} />
          </View>
          <TextField
            label="Telescope, lens or camera"
            value={text}
            onChangeText={setText}
            placeholder="e.g. Redcat or 533MC"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => onApply(text.trim())}
          />
          <Button title="Show photos" onPress={() => onApply(text.trim())} />
          <Button title="Clear filter" variant="link" onPress={() => onApply("")} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
