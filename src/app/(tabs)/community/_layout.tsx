import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { DarkTheme, Stack, type Theme, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { AuthProvider, useAuth } from "@/shared/auth";
import { palette, withAlpha } from "@/shared/theme";

/** Dark navigation colours, so nothing light shows behind screens while they slide in. */
const COMMUNITY_THEME: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.cream,
    background: palette.char,
    card: palette.char,
    text: palette.white,
    border: withAlpha(palette.white, 0.1),
  },
};

/**
 * Everything the community module needs (sign-in included) is set up here, so the app's root
 * layout stays untouched until the modules are combined.
 */
export default function CommunityLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="light" />
      <ThemeProvider value={COMMUNITY_THEME}>
        <AuthProvider>
          <CommunityNavigator />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

/** When a guard turns false, the user is sent to the screen that fits their sign-in state. */
function CommunityNavigator() {
  const { state } = useAuth();
  const queryClient = useQueryClient();
  const userId = state.status === "signedIn" || state.status === "recovering" ? state.session.user.id : null;
  // Nothing loaded for one account may be shown to the next one who signs in on this phone.
  useEffect(() => {
    queryClient.clear();
  }, [queryClient, userId]);

  if (state.status === "loading") {
    return (
      <View className="flex-1 items-center justify-center bg-char">
        <ActivityIndicator color={palette.white} />
      </View>
    );
  }

  const home =
    state.status === "signedIn"
      ? "/community"
      : state.status === "recovering"
        ? "/community/new-password"
        : "/community/sign-in";

  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: palette.char },
        headerTintColor: palette.white,
        contentStyle: { backgroundColor: palette.char },
      }}
    >
      <Stack.Protected guard={state.status === "signedOut"} redirectTo={home}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={state.status === "recovering"} redirectTo={home}>
        <Stack.Screen name="new-password" options={{ title: "", headerBackVisible: false }} />
      </Stack.Protected>
      <Stack.Protected guard={state.status === "signedIn"} redirectTo={home}>
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
        <Stack.Screen name="choose-username" options={{ title: "", headerBackVisible: false }} />
      </Stack.Protected>
    </Stack>
  );
}
