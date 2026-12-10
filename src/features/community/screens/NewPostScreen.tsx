import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from "react-native";
import { Button, FormMessage, TextField } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import type { Target } from "@/shared/targets";
import { palette, withAlpha } from "@/shared/theme";
import { TargetPicker } from "../components/TargetPicker";
import {
  EMPTY_POST_FORM,
  formatLocation,
  localDate,
  MAX_CAPTION_LENGTH,
  type PostForm,
  type PostFormErrors,
  prepareImages,
  roundCoordinate,
  useCreatePost,
  validatePostForm,
} from "../posts";

const SWITCH_COLORS = {
  trackColor: { false: withAlpha("#FFFFFF", 0.2), true: palette.tide },
  thumbColor: palette.cream,
  ios_backgroundColor: withAlpha("#FFFFFF", 0.2),
};

type Photo = { uri: string; width: number; height: number };
type SharedLocation =
  | { status: "off" }
  | { status: "locating" }
  | { status: "on"; latitude: number; longitude: number }
  | { status: "error"; message: string };

function SectionTitle({ children }: { children: string }) {
  return <Text className="pt-4 text-lg font-semibold text-white">{children}</Text>;
}

export function NewPostScreen() {
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : "";
  const createPost = useCreatePost(userId);

  const [photo, setPhoto] = useState<Photo | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [form, setForm] = useState<PostForm>(EMPTY_POST_FORM);
  const [errors, setErrors] = useState<PostFormErrors>({});
  const [location, setLocation] = useState<SharedLocation>({ status: "off" });
  const [solve, setSolve] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);

  const field = (key: keyof PostForm) => ({
    value: form[key],
    onChangeText: (text: string) => {
      setForm((current) => ({ ...current, [key]: text }));
      setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    },
    error: errors[key],
  });

  const pick = async (source: "library" | "camera") => {
    setMessage(null);
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setMessage("Camera access is off. Allow it in your phone's settings, or choose a photo from the gallery.");
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: "images", quality: 1, exif: false };
    const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const asset = result.assets[0];
    setPhoto({ uri: asset.uri, width: asset.width, height: asset.height });
  };

  const toggleLocation = async (on: boolean) => {
    if (!on) {
      setLocation({ status: "off" });
      return;
    }
    setLocation({ status: "locating" });
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocation({ status: "error", message: "Location access is off. Allow it in your phone's settings to add where you took this." });
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      setLocation({
        status: "on",
        latitude: roundCoordinate(position.coords.latitude),
        longitude: roundCoordinate(position.coords.longitude),
      });
    } catch {
      setLocation({ status: "error", message: "Couldn't find your location. Check that location is on and try again." });
    }
  };

  const submit = async () => {
    setMessage(null);
    const { details, errors: found } = validatePostForm(form, localDate());
    setErrors(found);
    if (!photo) {
      setMessage("Choose a photo first.");
      return;
    }
    if (Object.keys(found).length > 0) {
      setMessage("Check the highlighted fields.");
      return;
    }
    if (location.status === "locating") return;

    setPreparing(true);
    let images;
    try {
      images = await prepareImages(photo.uri);
    } catch {
      setPreparing(false);
      setMessage("This photo couldn't be read. Try another one.");
      return;
    }
    setPreparing(false);

    createPost.mutate(
      {
        post: {
          ...details,
          target_id: target?.id ?? null,
          solve_requested: solve,
          latitude: location.status === "on" ? location.latitude : null,
          longitude: location.status === "on" ? location.longitude : null,
        },
        images,
      },
      { onSuccess: () => router.back(), onError: (error) => setMessage(error.message) },
    );
  };

  const busy = preparing || createPost.isPending;

  return (
    <KeyboardAvoidingView className="flex-1 bg-char" behavior="padding" keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      <Stack.Screen options={{ title: "New post" }} />
      <ScrollView contentContainerClassName="gap-4 p-6 pb-12" keyboardShouldPersistTaps="handled">
        {photo ? (
          <Image
            source={{ uri: photo.uri }}
            style={{ width: "100%", aspectRatio: photo.width / photo.height, borderRadius: 12, backgroundColor: palette.ink }}
            contentFit="contain"
            accessibilityLabel="The chosen photo"
          />
        ) : (
          <View className="items-center justify-center rounded-xl border border-dashed border-white/25 py-12">
            <Text className="text-base text-white/50">No photo chosen yet</Text>
          </View>
        )}
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Button title={photo ? "Choose another" : "Choose photo"} onPress={() => pick("library")} disabled={busy} />
          </View>
          <View className="flex-1">
            <Button title="Take photo" onPress={() => pick("camera")} disabled={busy} />
          </View>
        </View>

        <SectionTitle>What is it?</SectionTitle>
        <TargetPicker label="Target (optional)" value={target} onChange={setTarget} />
        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <Text className="text-base text-white/70">Find what&apos;s in this photo</Text>
            <Text className="text-sm text-white/50">
              Sends your photo privately to Astrometry.net to work out where in the sky it is.
            </Text>
          </View>
          <Switch
            value={solve}
            onValueChange={setSolve}
            disabled={busy}
            accessibilityLabel="Find what's in this photo"
            {...SWITCH_COLORS}
          />
        </View>
        <TextField label="Caption (optional)" {...field("caption")} multiline maxLength={MAX_CAPTION_LENGTH} />

        <SectionTitle>How was it taken?</SectionTitle>
        <TextField label="Telescope or lens" {...field("telescope")} placeholder="e.g. Redcat 51" />
        <TextField label="Camera" {...field("camera")} placeholder="e.g. ZWO ASI533MC Pro" />
        <TextField label="Focal length (mm)" {...field("focalLength")} keyboardType="number-pad" placeholder="e.g. 250" />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <TextField label="One exposure (s)" {...field("subExposure")} keyboardType="decimal-pad" placeholder="e.g. 120" />
          </View>
          <View className="flex-1">
            <TextField label="Number of exposures" {...field("subCount")} keyboardType="number-pad" placeholder="e.g. 60" />
          </View>
        </View>
        <TextField label="Mount" {...field("mount")} placeholder="e.g. Sky-Watcher EQ6-R" />
        <TextField label="Filters" {...field("filters")} placeholder="e.g. L-eXtreme" />
        <TextField label="Date taken" {...field("capturedOn")} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />

        <SectionTitle>Where?</SectionTitle>
        <View className="flex-row items-center justify-between gap-4">
          <Text className="flex-1 text-base text-white/70">Add my rough location (within about 11 km)</Text>
          <Switch
            value={location.status === "on" || location.status === "locating"}
            onValueChange={toggleLocation}
            disabled={busy}
            accessibilityLabel="Add my rough location"
            {...SWITCH_COLORS}
          />
        </View>
        {location.status === "on" ? (
          <Text className="text-sm text-white/50">Will show as near {formatLocation(location.latitude, location.longitude)}</Text>
        ) : location.status === "locating" ? (
          <Text className="text-sm text-white/50">Finding your location…</Text>
        ) : location.status === "error" ? (
          <Text className="text-sm text-red-300">{location.message}</Text>
        ) : null}

        <FormMessage message={message} />
        <Button title={preparing ? "Preparing photo…" : "Post"} onPress={submit} busy={busy} disabled={location.status === "locating"} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
