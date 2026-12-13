import { Tabs } from "expo-router/js-tabs";
import { MoonStar, Sparkles, Users } from "lucide-react-native";

import { palette, withAlpha } from "@/shared/theme";

/** Bottom tabs. Each module adds its own tab here. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: palette.char },
        tabBarStyle: { backgroundColor: palette.ink, borderTopWidth: 0 },
        tabBarActiveTintColor: palette.cream,
        tabBarInactiveTintColor: withAlpha(palette.cream, 0.45),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Weather",
          tabBarIcon: ({ color, size }) => (
            <MoonStar color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="star-map"
        options={{
          title: "Star map",
          tabBarIcon: ({ color, size }) => (
            <Sparkles color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: "Community",
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
