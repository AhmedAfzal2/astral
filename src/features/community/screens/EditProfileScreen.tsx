import * as ImagePicker from "expo-image-picker";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Button, FormMessage, TextField } from "@/features/auth/components";
import type { FieldHint } from "@/features/auth/components/TextField";
import { useUsernameAvailability } from "@/features/auth/hooks/useUsernameAvailability";
import { MAX_BIO_LENGTH, normalizeUsername, useAuth, validateBio, validateUsername } from "@/shared/auth";
import { Avatar } from "../components/Avatar";
import { useChangeAvatar, useUpdateProfile } from "../hooks/useProfile";

/** Change your profile photo, username and bio. The photo is saved as soon as it is chosen. */
export function EditProfileScreen() {
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : "";
  const current = state.status === "signedIn" && state.profile.status === "loaded" ? state.profile.profile : null;
  const update = useUpdateProfile(userId);
  const avatar = useChangeAvatar(userId, current?.avatar_path ?? null);

  const choosePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
      exif: false,
    });
    if (!result.canceled) avatar.mutate(result.assets[0].uri);
  };

  const confirmRemovePhoto = () =>
    Alert.alert("Remove your profile photo?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => avatar.mutate(null) },
    ]);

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
    <KeyboardAvoidingView className="flex-1 bg-char" behavior="padding" keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      <Stack.Screen options={{ title: "Edit profile" }} />
      <ScrollView contentContainerClassName="gap-[16px] px-[16px] pb-[32px] pt-[12px]" keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center gap-[8px]">
          <View>
            <Avatar path={current?.avatar_path ?? null} username={current?.username ?? null} size={72} />
            {avatar.isPending ? (
              <View className="absolute inset-0 items-center justify-center rounded-full bg-black/40">
                <ActivityIndicator color="white" />
              </View>
            ) : null}
          </View>
          <View className="items-start">
            <Button
              title={current?.avatar_path ? "Change photo" : "Add a photo"}
              variant="link"
              onPress={choosePhoto}
              disabled={avatar.isPending}
            />
            {current?.avatar_path ? (
              <Button title="Remove photo" variant="quiet" onPress={confirmRemovePhoto} disabled={avatar.isPending} />
            ) : null}
          </View>
        </View>
        <FormMessage message={avatar.error?.message ?? null} />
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
          label={`Bio (up to ${MAX_BIO_LENGTH} characters)`}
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
