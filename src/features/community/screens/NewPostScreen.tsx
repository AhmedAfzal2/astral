import { Image } from "expo-image";
import * as Location from "expo-location";
import { router, Stack, useFocusEffect } from "expo-router";
import { ArrowLeft, X } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from "react-native";
import { Button, FormMessage, TextField } from "@/features/auth/components";
import { useAuth } from "@/shared/auth";
import type { Target } from "@/shared/targets";
import { palette, withAlpha } from "@/shared/theme";
import { IconButton } from "../components/IconButton";
import { TargetPicker } from "../components/TargetPicker";
import {
  choosePhoto,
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

const STEPS = ["Your photo", "What is in the photo?", "How did you take it?"];

type Photo = { uri: string; width: number; height: number };
type SharedLocation =
  | { status: "off" }
  | { status: "locating" }
  | { status: "on"; latitude: number; longitude: number }
  | { status: "error"; message: string };

function SwitchRow({
  title,
  detail,
  value,
  onChange,
  disabled,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (on: boolean) => void;
  disabled: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between gap-[16px] pt-[8px]">
      <View className="flex-1 gap-[2px]">
        <Text className="text-body font-semibold text-white">{title}</Text>
        <Text className="text-label text-white/50">{detail}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title} {...SWITCH_COLORS} />
    </View>
  );
}

/** Shares a photo chosen in the gallery, in three steps: the photo, what is in it, how it was taken. */
export function NewPostScreen() {
  const { state } = useAuth();
  const userId = state.status === "signedIn" ? state.session.user.id : "";
  const createPost = useCreatePost(userId);

  const [step, setStep] = useState(0);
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

  const busy = preparing || createPost.isPending;

  // Android's back button goes back one step, like the arrow in the header.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (step === 0) return false;
        if (!busy) setStep(step - 1);
        return true;
      });
      return () => subscription.remove();
    }, [step, busy]),
  );

  // The gallery opens straight away. Going back without a photo leaves the page.
  useEffect(() => {
    choosePhoto().then((first) => (first ? setPhoto(first) : router.back()));
  }, []);

  const changePhoto = async () => {
    const next = await choosePhoto();
    if (next) setPhoto(next);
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
    if (!photo) return;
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

  const photoStep = photo ? (
    <>
      <Image
        source={{ uri: photo.uri }}
        style={{ width: "100%", aspectRatio: photo.width / photo.height, maxHeight: 360, backgroundColor: palette.ink }}
        contentFit="contain"
        accessibilityLabel="The chosen photo"
      />
      <View className="-my-[8px] -ml-[8px] self-start">
        <Button title="Choose another" variant="link" onPress={changePhoto} />
      </View>
      <TextField
        label="Caption (optional)"
        {...field("caption")}
        placeholder="Say something about this photo"
        multiline
        maxLength={MAX_CAPTION_LENGTH}
      />
    </>
  ) : null;

  const objectStep = (
    <>
      <TargetPicker label="Object (optional)" value={target} onChange={setTarget} />
      <SwitchRow
        title="Find what's in this photo"
        detail="Sends your photo privately to Astrometry.net, or to Steersman if that fails, to work out where in the sky it is."
        value={solve}
        onChange={setSolve}
        disabled={busy}
      />
    </>
  );

  const gearStep = (
    <>
      <View className="flex-row gap-[12px]">
        <View className="flex-1">
          <TextField label="Telescope or lens" {...field("telescope")} placeholder="e.g. Redcat 51" />
        </View>
        <View className="flex-1">
          <TextField label="Camera" {...field("camera")} placeholder="e.g. ASI533MC Pro" />
        </View>
      </View>
      <View className="flex-row gap-[12px]">
        <View className="flex-1">
          <TextField label="Seconds per exposure" {...field("subExposure")} keyboardType="decimal-pad" placeholder="e.g. 120" />
        </View>
        <View className="flex-1">
          <TextField label="Number of exposures" {...field("subCount")} keyboardType="number-pad" placeholder="e.g. 60" />
        </View>
      </View>
      <View className="flex-row gap-[12px]">
        <View className="flex-1">
          <TextField label="Focal length (mm)" {...field("focalLength")} keyboardType="number-pad" placeholder="e.g. 250" />
        </View>
        <View className="flex-1">
          <TextField label="Filters" {...field("filters")} placeholder="e.g. L-eXtreme" />
        </View>
      </View>
      <View className="flex-row gap-[12px]">
        <View className="flex-1">
          <TextField label="Mount" {...field("mount")} placeholder="e.g. EQ6-R" />
        </View>
        <View className="flex-1">
          <TextField label="Date taken" {...field("capturedOn")} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        </View>
      </View>
      <SwitchRow
        title="Add my rough location"
        detail={
          location.status === "on"
            ? `Will show as near ${formatLocation(location.latitude, location.longitude)}`
            : location.status === "locating"
              ? "Finding your location…"
              : "Within about 11 km. Your exact spot is never shared."
        }
        value={location.status === "on" || location.status === "locating"}
        onChange={toggleLocation}
        disabled={busy}
      />
      {location.status === "error" ? (
        <Text className="text-label text-red-300">{location.message}</Text>
      ) : null}
      <Text className="text-label text-white/50">Everything here is optional.</Text>
      <FormMessage message={message} />
    </>
  );

  const lastStep = step === STEPS.length - 1;
  const BackIcon = step === 0 ? X : ArrowLeft;

  return (
    <KeyboardAvoidingView className="flex-1 bg-char" behavior="padding" keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      <Stack.Screen
        options={{
          title: "New post",
          headerBackVisible: false,
          gestureEnabled: step === 0,
          headerLeft: () => (
            <IconButton
              icon={BackIcon}
              edge="start"
              label={step === 0 ? "Close" : "Back one step"}
              disabled={busy}
              onPress={() => (step === 0 ? router.back() : setStep(step - 1))}
            />
          ),
          headerRight: () => (
            <Text className="text-label text-white/50">
              {step + 1} of {STEPS.length}
            </Text>
          ),
        }}
      />
      <View className="flex-row gap-[6px] px-[16px]" accessible={false}>
        {STEPS.map((title, index) => (
          <View key={title} className={`h-[3px] flex-1 ${index <= step ? "bg-cream" : "bg-white/25"}`} />
        ))}
      </View>
      {/* A new key for each step, so every step starts at the top. */}
      <ScrollView key={step} contentContainerClassName="gap-[16px] px-[16px] pb-[24px] pt-[20px]" keyboardShouldPersistTaps="handled">
        <Text className="text-title font-bold text-white" accessibilityRole="header">
          {STEPS[step]}
        </Text>
        {[photoStep, objectStep, gearStep][step]}
      </ScrollView>
      {photo ? (
        <View className="px-[16px] pb-[16px] pt-[12px]">
          {lastStep ? (
            <Button
              title={preparing ? "Preparing photo…" : "Post"}
              onPress={submit}
              busy={busy}
              disabled={location.status === "locating"}
            />
          ) : (
            <Button title="Next" onPress={() => setStep(step + 1)} />
          )}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
