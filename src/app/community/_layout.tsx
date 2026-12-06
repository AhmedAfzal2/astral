import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Stack, useNavigation } from "expo-router";
import { useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { AuthProvider, useAuth } from "@/shared/auth";

/**
 * Everything the community module needs (sign-in included) is set up here, so the app's root
 * layout stays untouched until the modules are combined.
 */
export default function CommunityLayout() {
  const navigation = useNavigation();
  // This module draws its own headers; hide the app-level one for the /community section.
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CommunityNavigator />
      </AuthProvider>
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
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator />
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
    <Stack>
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
