import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { postImageUrl } from "../posts";

/** A post's full-size photo on a black background. */
export function PhotoScreen() {
  const { path } = useLocalSearchParams<{ path?: string }>();
  return (
    <View className="flex-1 bg-black">
      <Stack.Screen options={{ title: "", headerStyle: { backgroundColor: "black" }, headerTintColor: "white" }} />
      {path ? (
        <Image
          source={{ uri: postImageUrl(path) }}
          style={{ flex: 1 }}
          contentFit="contain"
          transition={150}
          accessibilityLabel="Full-size photo"
        />
      ) : (
        <Text className="p-6 text-base text-white">This photo couldn&apos;t be found.</Text>
      )}
    </View>
  );
}
