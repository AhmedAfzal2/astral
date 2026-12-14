import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { normalizeEmail, resendSignUpCode, signIn, validateEmail } from "@/shared/auth";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";
import { Button, FormMessage, TextField } from "../components";

/** Darkens the photo towards the bottom, where the form is. */
const SHADE = `linear-gradient(to bottom, ${withAlpha("#000000", 0.1)}, ${withAlpha("#000000", 0.1)} 40%, ${withAlpha(palette.char, 0.9)})`;

/** The first screen of the community: the form over a photo of the Milky Way. */
export function SignInScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const found = { email: validateEmail(email), password: password ? null : "Enter your password." };
    setErrors(found);
    setMessage(null);
    if (found.email || found.password) return;

    setBusy(true);
    const result = await signIn(email, password);
    setBusy(false);
    // On success the community layout sends the user on, so there is nothing to do here.
    if (result.ok) return;
    if (result.code === "email_not_confirmed") {
      await resendSignUpCode(email);
      router.push({ pathname: "/community/verify-email", params: { email: normalizeEmail(email) } });
      return;
    }
    setMessage(result.message);
  };

  return (
    <View className="flex-1 bg-char">
      <Image source={require("@/assets/images/milky-way.jpg")} style={{ position: "absolute", inset: 0 }} contentFit="cover" accessible={false} />
      <View className="absolute inset-0" style={{ backgroundImage: SHADE }} />
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        <ScrollView
          contentContainerClassName="flex-grow justify-between gap-[32px] px-[24px] pb-[24px]"
          contentContainerStyle={{ paddingTop: insets.top + 32 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-display font-bold text-white">Astral</Text>
          <View className="gap-[16px]">
            <Text className="text-title font-bold text-white" accessibilityRole="header">
              Sign in
            </Text>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              error={errors.email}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              onSubmitEditing={submit}
            />
            <Pressable
              onPress={() => router.push("/community/forgot-password")}
              accessibilityRole="link"
              android_ripple={ripple.row}
              hitSlop={14}
              className="self-end ios:active:opacity-70"
            >
              <Text className="text-label font-medium text-white/80">Forgot password?</Text>
            </Pressable>
            <FormMessage message={message} />
            <Button title="Sign in" onPress={submit} busy={busy} />
            <Pressable
              onPress={() => router.push("/community/sign-up")}
              accessibilityRole="link"
              android_ripple={ripple.row}
              className="min-h-[48px] justify-center self-center px-[8px] ios:active:opacity-70"
            >
              <Text className="text-body text-white/80">
                New here? <Text className="font-semibold text-cream">Create an account</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
