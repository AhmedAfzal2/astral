import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/shared/auth";
import { Avatar } from "../components/Avatar";
import { NearbyGraph } from "../nearby/NearbyGraph";
import { NearbyMap } from "../nearby/NearbyMap";
import { type NearbyPerson, offsetKm, SAMPLE_CENTER, SAMPLE_PEOPLE } from "../nearby/sampleNearby";

type Mode = "map" | "graph";

const MODES: { mode: Mode; title: string }[] = [
  { mode: "map", title: "Map" },
  { mode: "graph", title: "Connections" },
];

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <View className="flex-row rounded-full bg-black/60 p-1" accessibilityRole="tablist">
      {MODES.map((option) => {
        const active = option.mode === mode;
        return (
          <Pressable
            key={option.mode}
            onPress={() => onChange(option.mode)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className={`rounded-full px-4 py-1.5 ${active ? "bg-white" : ""}`}
          >
            <Text className={`text-sm font-semibold ${active ? "text-zinc-900" : "text-white"}`}>{option.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PersonCard({ person, onClose }: { person: NearbyPerson; onClose: () => void }) {
  const { distance } = offsetKm(SAMPLE_CENTER, person);
  return (
    <View className="gap-3 rounded-2xl bg-white p-4 shadow-lg">
      <View className="flex-row items-center gap-3">
        <Avatar path={person.avatar_path} username={person.username} size={48} />
        <View className="flex-1">
          <Text className="text-base font-semibold text-zinc-900">{person.username}</Text>
          <Text className="text-sm text-zinc-500">
            About {Math.round(distance)} km away · {person.postCount} photos
          </Text>
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
          <Text className="text-lg text-zinc-400">✕</Text>
        </Pressable>
      </View>
      <View className="flex-row flex-wrap gap-1.5">
        {person.targets.map((target) => (
          <Text key={target} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
            {target}
          </Text>
        ))}
      </View>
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
  const insets = useSafeAreaInsets();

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
    <View className="flex-1 bg-[#0b1020]">
      <Stack.Screen options={{ title: "Nearby" }} />
      {mode === "map" ? <NearbyMap {...viewProps} /> : <NearbyGraph {...viewProps} />}

      <View className="absolute left-0 right-0 top-3 items-center gap-2" pointerEvents="box-none">
        <ModeSwitch mode={mode} onChange={setMode} />
        <Text className="rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-amber-950">
          Preview with sample people
        </Text>
      </View>

      {selected ? (
        <View className="absolute left-3 right-3" style={{ bottom: insets.bottom + 12 }}>
          <PersonCard person={selected} onClose={() => setSelected(null)} />
        </View>
      ) : null}
    </View>
  );
}
