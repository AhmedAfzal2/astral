import { Stack } from "expo-router";
import { palette } from "@/shared/theme";

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        title: "",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: palette.char },
        headerTintColor: palette.white,
        contentStyle: { backgroundColor: palette.char },
      }}
    >
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
    </Stack>
  );
}
