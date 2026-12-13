import { router } from "expo-router";
import { useState } from "react";
import { normalizeEmail, resendSignUpCode, signIn, validateEmail } from "@/shared/auth";
import { AuthScreen, Button, FormMessage, TextField } from "../components";

export function SignInScreen() {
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
    <AuthScreen title="Sign in" subtitle="Share your images and find astrophotographers nearby.">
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
      <FormMessage message={message} />
      <Button title="Sign in" onPress={submit} busy={busy} />
      <Button title="Forgot your password?" variant="link" onPress={() => router.push("/community/forgot-password")} />
      <Button title="New here? Create an account" variant="link" onPress={() => router.push("/community/sign-up")} />
    </AuthScreen>
  );
}
