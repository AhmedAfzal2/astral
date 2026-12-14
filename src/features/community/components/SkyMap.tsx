import { Image } from "expo-image";
import { X } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/features/auth/components";
import { palette } from "@/shared/theme";
import { IconButton } from "./IconButton";

/** Size of the map picture. Pin positions are in these units. */
const MAP = { width: 360, height: 474 };

// Sample photos, the same for everyone, until the map is drawn from the person's own posts.
const PHOTOS = [
  {
    name: "Orion Nebula",
    details: "2 h exposure · 11 Dec 2026",
    image: require("@/assets/images/sky-map/orion.jpg"),
    x: 46,
    y: 377,
  },
  {
    name: "Andromeda Galaxy",
    details: "4 h exposure · 14 Nov 2026",
    image: require("@/assets/images/sky-map/andromeda.jpg"),
    x: 313,
    y: 192,
  },
  {
    name: "Heart Nebula",
    details: "6 h exposure · 20 Nov 2026",
    image: require("@/assets/images/sky-map/heart.jpg"),
    x: 212,
    y: 71,
  },
];

type SkyPhoto = (typeof PHOTOS)[number];

function Pin({ photo, selected, onPress }: { photo: SkyPhoto; selected: boolean; onPress: () => void }) {
  const size = selected ? 46 : 42;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={photo.name}
      hitSlop={6}
      className="absolute"
      style={{
        left: `${(photo.x / MAP.width) * 100}%`,
        top: `${(photo.y / MAP.height) * 100}%`,
        marginLeft: -size / 2,
        marginTop: -size / 2,
      }}
    >
      <Image
        source={photo.image}
        style={{
          width: size,
          height: size,
          borderRadius: 8,
          borderWidth: selected ? 2.5 : 1.5,
          borderColor: selected ? palette.cream : palette.white,
        }}
      />
    </Pressable>
  );
}

function FullPhoto({ photo, onClose }: { photo: SkyPhoto; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 bg-black" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View className="px-[4px]">
          <IconButton icon={X} label="Close photo" onPress={onClose} />
        </View>
        <Image source={photo.image} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={photo.name} />
        <View className="gap-[2px] p-[16px]">
          <Text className="text-body font-semibold text-white">{photo.name}</Text>
          <Text className="text-label text-white/70">{photo.details}</Text>
        </View>
      </View>
    </Modal>
  );
}

/** Constellations with photos pinned where their objects are. Tapping a pin shows that photo below. */
export function SkyMap() {
  const [selected, setSelected] = useState<SkyPhoto>(PHOTOS[0]);
  const [open, setOpen] = useState(false);
  return (
    <View>
      <View style={{ width: "100%", aspectRatio: MAP.width / MAP.height }}>
        <Image source={require("@/assets/images/sky-map/map.png")} style={{ flex: 1 }} accessible={false} />
        {PHOTOS.map((photo) => (
          <Pin key={photo.name} photo={photo} selected={photo === selected} onPress={() => setSelected(photo)} />
        ))}
      </View>
      <View className="flex-row gap-[16px] p-[16px]">
        <Image source={selected.image} style={{ width: 94, height: 94, borderRadius: 4 }} accessible={false} />
        <View className="flex-1 items-start">
          <Text className="text-body font-semibold text-white">{selected.name}</Text>
          <Text className="text-label text-white/70">{selected.details}</Text>
          <View className="-ml-[8px] mt-auto">
            <Button title="Open photo" variant="link" onPress={() => setOpen(true)} />
          </View>
        </View>
      </View>
      {open ? <FullPhoto photo={selected} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}
