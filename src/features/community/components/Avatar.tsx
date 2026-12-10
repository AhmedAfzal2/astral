import { Image } from "expo-image";
import { Text, View } from "react-native";
import { avatarUrl } from "@/shared/auth";

type Props = {
  path: string | null;
  username: string | null;
  size: number;
};

/** A round profile photo, or the first letter of the username for someone without one. */
export function Avatar({ path, username, size }: Props) {
  if (path) {
    return (
      <Image
        source={{ uri: avatarUrl(path) }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#e4e4e7" }}
        contentFit="cover"
        transition={150}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  }
  return (
    <View
      className="items-center justify-center bg-indigo-100"
      style={{ width: size, height: size, borderRadius: size / 2 }}
      accessible={false}
    >
      <Text className="font-semibold text-indigo-700" style={{ fontSize: size * 0.42 }}>
        {(username?.[0] ?? "?").toUpperCase()}
      </Text>
    </View>
  );
}
