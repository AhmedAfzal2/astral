import { router, Stack, useNavigation } from "expo-router";
import type { DrawerNavigationProp } from "expo-router/drawer";
import { Menu, Plus, SlidersHorizontal } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import type { TargetCategory } from "@/shared/targets";
import { palette } from "@/shared/theme";
import { CategoryTabs, EquipmentFilter } from "../components/FeedFilterBar";
import { IconButton } from "../components/IconButton";
import { PostList } from "../components/PostList";

/** Newest posts first, with filters by object type or equipment. */
export function FeedScreen() {
  const menu = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>("/(tabs)/community/(app)");
  const [category, setCategory] = useState<TargetCategory | null>(null);
  const [equipment, setEquipment] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const filtered = category !== null || equipment !== "";

  return (
    <>
      <Stack.Screen
        options={{
          title: "Community",
          headerLeft: () => <IconButton icon={Menu} edge="start" label="Open menu" onPress={() => menu.openDrawer()} />,
          headerRight: () => (
            <View className="flex-row">
              <IconButton
                icon={SlidersHorizontal}
                edge="end"
                label={equipment ? `Filter photos, showing ${equipment}` : "Filter photos"}
                color={equipment ? palette.cream : palette.white}
                onPress={() => setFilterOpen(true)}
              />
              <IconButton icon={Plus} edge="end" label="New post" onPress={() => router.push("/community/new-post")} />
            </View>
          ),
        }}
      />
      <CategoryTabs category={category} onChange={setCategory} />
      <PostList
        key={`${category} ${equipment}`}
        filters={{ category, equipment: equipment || null }}
        emptyText={filtered ? "No posts match these filters." : "No posts yet. Share the first photo!"}
      />
      {filterOpen ? (
        <EquipmentFilter
          equipment={equipment}
          onApply={(text) => {
            setEquipment(text);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      ) : null}
    </>
  );
}
