import { router, Stack, useNavigation } from "expo-router";
import type { DrawerNavigationProp } from "expo-router/drawer";
import { Menu } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import type { TargetCategory } from "@/shared/targets";
import { palette } from "@/shared/theme";
import { FeedFilterBar } from "../components/FeedFilterBar";
import { PostList } from "../components/PostList";
import { useDebouncedValue } from "../hooks/useDebouncedValue";

/** Newest posts first, with filters by object type or equipment. */
export function FeedScreen() {
  const menu = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>("/(tabs)/community/(app)");
  const [category, setCategory] = useState<TargetCategory | null>(null);
  const [equipment, setEquipment] = useState("");
  const debouncedEquipment = useDebouncedValue(equipment.trim());
  const filtered = category !== null || debouncedEquipment !== "";

  return (
    <>
      <Stack.Screen
        options={{
          title: "Community",
          headerLeft: () => (
            <Pressable
              onPress={() => menu.openDrawer()}
              accessibilityRole="button"
              accessibilityLabel="Open menu"
              hitSlop={12}
              className="mr-5 active:opacity-70"
            >
              <Menu color={palette.white} size={24} />
            </Pressable>
          ),
          headerRight: () => (
            <Pressable
              onPress={() => router.push("/community/new-post")}
              accessibilityRole="button"
              hitSlop={8}
              className="active:opacity-70"
            >
              <Text className="text-base font-semibold text-white">New post</Text>
            </Pressable>
          ),
        }}
      />
      <PostList
        filters={{ category, equipment: debouncedEquipment || null }}
        header={
          <FeedFilterBar category={category} onCategoryChange={setCategory} equipment={equipment} onEquipmentChange={setEquipment} />
        }
        emptyText={filtered ? "No posts match these filters." : "No posts yet. Share the first photo!"}
      />
    </>
  );
}
