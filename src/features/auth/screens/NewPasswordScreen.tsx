import { useState } from "react";
import {
  MIN_PASSWORD_LENGTH,
  signOut,
  updatePassword,
  useAuth,
  validatePassword,
  validatePasswordConfirmation,
} from "@/shared/auth";
import { AuthScreen, Button, FormMessage, TextField } from "../components";

/** Shown after a reset code is accepted, until the user sets a new password or cancels. */
export function NewPasswordScreen() {
  const { state } = useAuth();
  const email = state.status === "recovering" ? (state.session.user.email ?? "") : "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<{ password?: string | null; confirmation?: string | null }>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const found = {
      password: validatePassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
    };
    setErrors(found);
    setMessage(null);
    if (found.password || found.confirmation) return;
    setBusy(true);
    const result = await updatePassword(password);
    setBusy(false);
    // On success the user is fully signed in and the community layout moves them on.
    if (!result.ok) setMessage(result.message);
  };

  return (
    <AuthScreen title="Choose a new password">
      {/* Read-only, so password managers save the new password for the right account. */}
      <TextField
        label="Account"
        value={email}
        editable={false}
        autoComplete="username"
        textContentType="username"
      />
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label="Confirm new password"
        value={confirmation}
        onChangeText={setConfirmation}
        error={errors.confirmation}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={submit}
      />
      <FormMessage message={message} />
      <Button title="Save password" onPress={submit} busy={busy} />
      <Button title="Cancel" variant="link" disabled={busy} onPress={() => signOut()} />
    </AuthScreen>
  );
}
