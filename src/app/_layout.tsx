import { Stack } from "expo-router";
import "../../global.css";

import { loadStarCatalog } from "@/features/framing/catalog/starReader";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

export default function RootLayout() {
  // load the star catalog for the framing screens as soon as the app launches
  useEffect(() => {
    loadStarCatalog().catch((err) => {
      console.error("Failed to preload star catalog:", err);
    });
    loadStarCatalog().catch((err) => {
      console.error("Failed to preload star tiles:", err);
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
