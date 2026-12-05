import { router } from "expo-router";
import { useState } from "react";
import {
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  signUp,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
} from "@/shared/auth";
import { AuthScreen, Button, FormMessage, TextField } from "../components";

type Errors = { email?: string | null; password?: string | null; confirmation?: string | null };

export function SignUpScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const found = {
      email: validateEmail(email),
      password: validatePassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
    };
    setErrors(found);
    setMessage(null);
    if (found.email || found.password || found.confirmation) return;

    setBusy(true);
    const result = await signUp(email, password);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (result.value === "verify") {
      router.replace({ pathname: "/community/verify-email", params: { email: normalizeEmail(email) } });
    }
  };

  return (
    <AuthScreen title="Create an account" subtitle="We'll email you a code to confirm your address.">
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
        placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label="Confirm password"
        value={confirmation}
        onChangeText={setConfirmation}
        error={errors.confirmation}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={submit}
      />
      <FormMessage message={message} />
      <Button title="Create account" onPress={submit} busy={busy} />
      <Button title="Already have an account? Sign in" variant="link" onPress={() => router.replace("/community/sign-in")} />
    </AuthScreen>
  );
}
