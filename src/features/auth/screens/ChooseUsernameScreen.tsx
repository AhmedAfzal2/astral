import { router } from "expo-router";
import { useState } from "react";
import { normalizeUsername, setUsername, signOut, useAuth, validateUsername } from "@/shared/auth";
import { AuthScreen, Button, FormMessage, TextField } from "../components";
import type { FieldHint } from "../components/TextField";
import { type UsernameAvailability, useUsernameAvailability } from "../hooks/useUsernameAvailability";

function availabilityHint(availability: UsernameAvailability, username: string): FieldHint | null {
  const name = normalizeUsername(username);
  switch (availability) {
    case "checking":
      return { text: "Checking...", tone: "neutral" };
    case "available":
      return { text: `@${name} is available`, tone: "success" };
    case "taken":
      return { text: `@${name} is taken. Try another one.`, tone: "error" };
    case "invalid":
      return { text: validateUsername(name) ?? "", tone: "neutral" };
    default:
      return null;
  }
}

/** First time after confirming the email: the user picks their public username. */
export function ChooseUsernameScreen() {
  const { state, setProfile } = useAuth();
  const [username, setUsernameText] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const availability = useUsernameAvailability(username, state.status === "signedIn" ? state.session.user.id : null);

  const submit = async () => {
    if (state.status !== "signedIn") return;
    const found = validateUsername(username);
    setFieldError(found);
    setMessage(null);
    if (found) return;
    setBusy(true);
    const result = await setUsername(state.session.user.id, username);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setProfile(result.value);
    router.replace("/community");
  };

  return (
    <AuthScreen title="Choose a username" subtitle="This is how other astrophotographers will see you.">
      <TextField
        label="Username"
        value={username}
        onChangeText={(text) => {
          setUsernameText(text);
          setFieldError(null);
        }}
        error={fieldError}
        hint={availabilityHint(availability, username)}
        placeholder="3 to 20 letters, numbers or _"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        textContentType="username"
        maxLength={20}
        onSubmitEditing={submit}
      />
      <FormMessage message={message} />
      <Button title="Continue" onPress={submit} busy={busy} disabled={availability === "taken"} />
      <Button title="Sign out" variant="link" disabled={busy} onPress={() => signOut()} />
    </AuthScreen>
  );
}
