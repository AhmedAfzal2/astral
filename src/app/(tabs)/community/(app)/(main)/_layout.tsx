import { Stack } from "expo-router";
import { palette } from "@/shared/theme";

export default function CommunityStackLayout() {
  return (
    <Stack
      screenOptions={{
        title: "Community",
        headerStyle: { backgroundColor: palette.char },
        headerTintColor: palette.white,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: palette.char },
      }}
    />
  );
}
