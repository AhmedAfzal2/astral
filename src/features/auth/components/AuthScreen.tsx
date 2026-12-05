import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";

/** Common layout for the auth screens: title, optional explanation, then the form. */
export function AuthScreen({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <KeyboardAvoidingView className="flex-1 bg-white" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerClassName="flex-grow justify-center p-6" keyboardShouldPersistTaps="handled">
        <Text className="text-3xl font-bold text-zinc-900">{title}</Text>
        {subtitle ? <Text className="mt-2 text-base text-zinc-600">{subtitle}</Text> : null}
        <View className="mt-8 gap-4">{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
