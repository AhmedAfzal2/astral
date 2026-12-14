import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { AuthScreen, Button, FormMessage, TextField } from "@/features/auth/components";
import {
  changePassword,
  MIN_PASSWORD_LENGTH,
  useAuth,
  validatePassword,
  validatePasswordConfirmation,
} from "@/shared/auth";

type Errors = { current?: string | null; password?: string | null; confirmation?: string | null };

/** Change your password; the current one is asked for first. */
export function ChangePasswordScreen() {
  const { state } = useAuth();
  const email = state.status === "signedIn" ? (state.session.user.email ?? "") : "";
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const found: Errors = {
      current: current ? null : "Enter your current password.",
      password: validatePassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
    };
    setErrors(found);
    setMessage(null);
    if (found.current || found.password || found.confirmation) return;
    setBusy(true);
    const result = await changePassword(email, current, password);
    setBusy(false);
    if (!result.ok) {
      if (result.code === "invalid_credentials") setErrors({ current: result.message });
      else setMessage(result.message);
      return;
    }
    Alert.alert("Password changed", "Use your new password next time you sign in.", [{ text: "OK", onPress: () => router.back() }]);
  };

  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <AuthScreen title="Change password" subtitle="Enter your current password, then choose a new one.">
        {/* Read-only, so password managers update the password of the right account. */}
        <TextField label="Account" value={email} editable={false} autoComplete="username" textContentType="username" />
        <TextField
          label="Current password"
          value={current}
          onChangeText={(text) => {
            setCurrent(text);
            setErrors((found) => ({ ...found, current: null }));
          }}
          error={errors.current}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
        />
        <TextField
          label="New password"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setErrors((found) => ({ ...found, password: null }));
          }}
          error={errors.password}
          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <TextField
          label="Confirm new password"
          value={confirmation}
          onChangeText={(text) => {
            setConfirmation(text);
            setErrors((found) => ({ ...found, confirmation: null }));
          }}
          error={errors.confirmation}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          onSubmitEditing={submit}
        />
        <FormMessage message={message} />
        <Button title="Save password" onPress={submit} busy={busy} />
      </AuthScreen>
    </>
  );
}
