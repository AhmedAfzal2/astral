import { router, Stack } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { Button, FormMessage, TextField } from "@/features/auth/components";
import type { FieldHint } from "@/features/auth/components/TextField";
import { useUsernameAvailability } from "@/features/auth/hooks/useUsernameAvailability";
import { MAX_BIO_LENGTH, normalizeUsername, useAuth, validateBio, validateUsername } from "@/shared/auth";
import { useUpdateProfile } from "../hooks/useProfile";

/** Change your username and bio. */
export function EditProfileScreen() {
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : "";
  const current = state.status === "signedIn" && state.profile.status === "loaded" ? state.profile.profile : null;
  const update = useUpdateProfile(userId);

  const [username, setUsername] = useState(current?.username ?? "");
  const [bio, setBio] = useState(current?.bio ?? "");
  const [errors, setErrors] = useState<{ username?: string | null; bio?: string | null }>({});
  const availability = useUsernameAvailability(username, userId || null);

  const name = normalizeUsername(username);
  const hint: FieldHint | null =
    availability === "checking"
      ? { text: "Checking...", tone: "neutral" }
      : availability === "taken"
        ? { text: `@${name} is taken. Try another one.`, tone: "error" }
        : availability === "invalid"
          ? { text: validateUsername(name) ?? "", tone: "neutral" }
          : availability === "available" && name !== current?.username
            ? { text: `@${name} is available`, tone: "success" }
            : null;

  const save = () => {
    const found = { username: validateUsername(username), bio: validateBio(bio) };
    setErrors(found);
    if (found.username || found.bio || availability === "taken") return;
    update.mutate({ username, bio }, { onSuccess: () => router.back() });
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-white" behavior="padding" keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      <Stack.Screen options={{ title: "Edit profile" }} />
      <ScrollView contentContainerClassName="gap-4 p-6 pb-12" keyboardShouldPersistTaps="handled">
        <TextField
          label="Username"
          value={username}
          onChangeText={(text) => {
            setUsername(text);
            setErrors((found) => ({ ...found, username: null }));
          }}
          error={errors.username}
          hint={hint}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username-new"
          textContentType="username"
          maxLength={20}
        />
        <TextField
          label={`Bio (optional, up to ${MAX_BIO_LENGTH} characters)`}
          value={bio}
          onChangeText={(text) => {
            setBio(text);
            setErrors((found) => ({ ...found, bio: null }));
          }}
          error={errors.bio}
          placeholder="e.g. Imaging nebulae with a Redcat 51"
          multiline
        />
        <FormMessage message={update.error?.message ?? null} />
        <Button title="Save" onPress={save} busy={update.isPending} disabled={availability === "taken" || availability === "checking"} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
