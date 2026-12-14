import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, Text, View } from "react-native";

/** Common layout for the account screens: title, optional explanation, then the form. */
export function AuthScreen({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <KeyboardAvoidingView className="flex-1 bg-char" behavior="padding">
      <ScrollView contentContainerClassName="px-[16px] pb-[32px] pt-[12px]" keyboardShouldPersistTaps="handled">
        <Text className="text-display font-bold text-white" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text className="mt-[6px] text-body text-white/70">{subtitle}</Text> : null}
        <View className="mt-[20px] gap-[16px]">{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
