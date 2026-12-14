import { Image, Text, View } from "react-native";
import { palette } from "@/shared/theme";
import type { NearbyPerson } from "./sampleNearby";

export const PHOTO_PIN = 48;
export const YOU_DOT = 16;

/** Someone's newest photo with their name under it. */
export function PersonPin({ person, selected }: { person: NearbyPerson; selected: boolean }) {
  return (
    <View className="items-center">
      <Image
        source={person.photos[0].image}
        style={{
          width: PHOTO_PIN,
          height: PHOTO_PIN,
          borderRadius: 8,
          borderWidth: selected ? 3 : 2,
          borderColor: selected ? palette.cream : palette.white,
        }}
        fadeDuration={0}
        accessible={false}
      />
      <Text className="mt-[4px] text-caption font-semibold text-white" numberOfLines={1}>
        {person.username}
      </Text>
    </View>
  );
}

export function YouPin() {
  return (
    <View className="items-center" accessible accessibilityLabel="You">
      <View className="rounded-full bg-cream" style={{ width: YOU_DOT, height: YOU_DOT }} />
      <Text className="mt-[4px] text-caption font-semibold text-cream">You</Text>
    </View>
  );
}
