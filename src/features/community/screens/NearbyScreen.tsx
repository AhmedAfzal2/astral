import { Image } from "expo-image";
import { Stack } from "expo-router";
import { X } from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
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
    <View className="gap-[14px] rounded-t-[16px] bg-char px-[16px] pb-[18px] pt-[14px]">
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
      <View className="flex-row gap-[2px]">
        {person.photos.map((photo) => (
          <Image key={photo.object} source={photo.image} style={{ flex: 1, height: 100 }} accessibilityLabel={photo.object} />
        ))}
      </View>
    </View>
  );
}

/** Astronomers near you, on a map or as a connections graph. Shows sample people until the backend serves real ones. */
export function NearbyScreen() {
  const [mode, setMode] = useState<Mode>("map");
  const [selected, setSelected] = useState<NearbyPerson | null>(null);

  const viewProps = {
    center: SAMPLE_CENTER,
    people: SAMPLE_PEOPLE,
    selectedId: selected?.id ?? null,
    onSelect: setSelected,
  };

  return (
    <View className="flex-1 bg-char">
      <Stack.Screen options={{ title: "Nearby" }} />
      <View className="flex-row border-b border-white/10" accessibilityRole="tablist">
        {MODES.map((option) => (
          <TextTab
            even
            key={option.mode}
            label={option.title}
            selected={option.mode === mode}
            onPress={() => setMode(option.mode)}
          />
        ))}
      </View>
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
