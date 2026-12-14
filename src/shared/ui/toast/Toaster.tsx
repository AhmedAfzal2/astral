import { CircleAlert, CircleCheck, Info, X } from "lucide-react-native";
import { ActivityIndicator, Pressable, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette, withAlpha } from "@/shared/theme";

import { AppText } from "../AppText";
import { toast } from "./toast";
import { type Toast, useToastStore } from "./toastStore";

const ACCENT: Record<Toast["kind"], string> = {
  loading: palette.cream,
  success: palette.go,
  error: palette.poor,
  info: palette.cream,
};

/**
 * Shows the app's toasts at the top of the screen, above everything. Mount once, in the
 * root layout. Toasts slide in and out; tap one (or its ×) to hide it.
 */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const insets = useSafeAreaInsets();
  if (toasts.length === 0) return null;
  return (
    <View
      pointerEvents="box-none"
      className="absolute left-0 right-0 items-center gap-2 px-4"
      style={{ top: insets.top + 8, zIndex: 1000, elevation: 1000 }}
    >
      {toasts.map((t) => (
        <ToastView key={t.id} toast={t} />
      ))}
    </View>
  );
}

function ToastView({ toast: t }: { toast: Toast }) {
  const color = ACCENT[t.kind];
  const Icon = t.kind === "success" ? CircleCheck : t.kind === "error" ? CircleAlert : Info;
  return (
    <Animated.View
      entering={FadeInUp.duration(220)}
      exiting={FadeOutUp.duration(180)}
      layout={LinearTransition.duration(200)}
      className="w-full max-w-md"
    >
      <Pressable
        onPress={() => toast.dismiss(t.id)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={t.message}
        className="min-h-12 flex-row items-center gap-3 rounded-2xl px-4 py-3"
        style={{
          backgroundColor: palette.ink,
          borderWidth: 1,
          borderColor: withAlpha(color, 0.35),
          shadowColor: "#000",
          shadowOpacity: 0.35,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 8,
        }}
      >
        {t.kind === "loading" ? <ActivityIndicator size="small" color={color} /> : <Icon size={20} color={color} />}
        <AppText variant="caption" className="flex-1" numberOfLines={3}>
          {t.message}
        </AppText>
        {t.kind !== "loading" && <X size={16} color={withAlpha(palette.cream, 0.5)} />}
      </Pressable>
    </Animated.View>
  );
}
