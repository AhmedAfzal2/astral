import { Stack } from "expo-router";
import { X } from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "@/shared/auth";
import { Avatar } from "../components/Avatar";
import { IconButton } from "../components/IconButton";
import { TextTab } from "../components/TextTab";
import { NearbyGraph } from "../nearby/NearbyGraph";
import { NearbyMap } from "../nearby/NearbyMap";
import { type NearbyPerson, offsetKm, SAMPLE_CENTER, SAMPLE_PEOPLE } from "../nearby/sampleNearby";

type Mode = "map" | "graph";

const MODES: { mode: Mode; title: string }[] = [
  { mode: "map", title: "Map" },
  { mode: "graph", title: "Connections" },
];

function PersonPanel({ person, onClose }: { person: NearbyPerson; onClose: () => void }) {
  const { distance } = offsetKm(SAMPLE_CENTER, person);
  return (
    <View className="gap-[12px] rounded-t-[16px] bg-char p-[16px]">
      <View className="flex-row items-center gap-[12px]">
        <Avatar path={person.avatar_path} username={person.username} size={40} />
        <View className="flex-1">
          <Text className="text-body font-semibold text-white">{person.username}</Text>
          <Text className="text-label text-white/70">
            About {Math.round(distance)} km away · {person.postCount} photos
          </Text>
        </View>
        <IconButton icon={X} edge="end" label="Close" onPress={onClose} />
      </View>
      <Text className="text-label text-white/70">Photographed {person.targets.join(", ")}</Text>
    </View>
  );
}

/**
 * Astronomers near you, shown on a map or as a connections graph. A preview with sample people:
 * nothing here is loaded from or sent to the backend yet.
 */
export function NearbyScreen() {
  const { state } = useAuth();
  const profile = state.status === "signedIn" && state.profile.status === "loaded" ? state.profile.profile : null;
  const me = { username: profile?.username ?? null, avatar_path: profile?.avatar_path ?? null };

  const [mode, setMode] = useState<Mode>("map");
  const [selected, setSelected] = useState<NearbyPerson | null>(null);

  const viewProps = {
    center: SAMPLE_CENTER,
    me,
    people: SAMPLE_PEOPLE,
    selectedId: selected?.id ?? null,
    onSelect: setSelected,
  };

  return (
    <View className="flex-1 bg-char">
      <Stack.Screen options={{ title: "Nearby" }} />
      <View className="flex-row gap-[24px] px-[16px]" accessibilityRole="tablist">
        {MODES.map((option) => (
          <TextTab
            key={option.mode}
            label={option.title}
            selected={option.mode === mode}
            onPress={() => setMode(option.mode)}
          />
        ))}
      </View>
      <Text className="px-[16px] py-[8px] text-caption text-white/50">
        {mode === "map"
          ? "Preview with sample people."
          : "Preview with sample people. A cream line joins two people who photographed the same object."}
      </Text>
      <View className="flex-1">
        {mode === "map" ? <NearbyMap {...viewProps} /> : <NearbyGraph {...viewProps} />}
        {selected ? (
          <View className="absolute inset-x-0 bottom-0">
            <PersonPanel person={selected} onClose={() => setSelected(null)} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
