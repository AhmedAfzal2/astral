import { router, Stack } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useAuth } from "@/shared/auth";
import type { TargetCategory } from "@/shared/targets";
import { FeedFilterBar } from "../components/FeedFilterBar";
import { PostList } from "../components/PostList";
import { useDebouncedValue } from "../hooks/useDebouncedValue";

function HeaderButton({ title, onPress, side }: { title: string; onPress: () => void; side: "left" | "right" }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} className={`active:opacity-70 ${side === "left" ? "mr-6" : "ml-6"}`}>
      <Text className="text-base font-semibold text-white">{title}</Text>
    </Pressable>
  );
}

/** Newest posts first, with filters by object type or equipment. */
export function FeedScreen() {
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : null;

  const [category, setCategory] = useState<TargetCategory | null>(null);
  const [equipment, setEquipment] = useState("");
  const debouncedEquipment = useDebouncedValue(equipment.trim());
  const filtered = category !== null || debouncedEquipment !== "";

  return (
    <>
      <Stack.Screen
        options={{
          title: "Community",
          headerLeft: userId
            ? () => (
                <HeaderButton
                  title="Me"
                  side="left"
                  onPress={() => router.push({ pathname: "/community/user/[id]", params: { id: userId } })}
                />
              )
            : undefined,
          headerRight: () => (
            <View className="flex-row">
              <HeaderButton title="Nearby" side="right" onPress={() => router.push("/community/nearby")} />
              <HeaderButton title="New post" side="right" onPress={() => router.push("/community/new-post")} />
            </View>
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
