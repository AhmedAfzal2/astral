import { useObserverLocation } from "@/features/framing/sensors";
import { useNow } from "@/shared/hooks/useNow";
import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";
import { Observer } from "astronomy-engine";
import { Stack } from "expo-router";
import { Minus, Plus, type LucideIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Switch, useWindowDimensions, View } from "react-native";
import { PolarScopeView } from "../components/PolarScopeView";
import { loadMount, MOUNTS, saveMount, type Mount } from "../mounts";
import { decimalYear, polarisDistance, polarisHourAngle } from "../polaris";
import { CLOCK_HOURS, polarisClockReading, polarisViewAngle } from "../reticle";

const DIAL_STEP = 0.5;

const SWITCH_COLORS = {
  trackColor: { false: withAlpha("#FFFFFF", 0.2), true: palette.tide },
  thumbColor: palette.cream,
};

const pad = (n: number) => String(n).padStart(2, "0");

function formatClock(hours: number) {
  const minutes = Math.round(hours * 60) % (CLOCK_HOURS * 60);
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
}

function formatHourAngle(hours: number) {
  const seconds = Math.round(hours * 3600) % 86400;
  return `${Math.floor(seconds / 3600)}h ${pad(Math.floor((seconds % 3600) / 60))}m ${pad(seconds % 60)}s`;
}

function StepButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      className="h-11 w-11 items-center justify-center rounded-full bg-tide active:opacity-70"
    >
      <Icon size={20} color={palette.cream} />
    </Pressable>
  );
}

function MountChip({ mount, selected, onPress }: { mount: Mount; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`min-h-11 justify-center rounded-full border px-4 active:opacity-70 ${
        selected ? "border-cream bg-cream" : "border-cream/25"
      }`}
    >
      <AppText tone={selected ? "inverse" : "primary"} className="font-semibold">
        {mount.name}
      </AppText>
    </Pressable>
  );
}

const Divider = () => <View className="h-px bg-cream/10" />;

function Message({ children }: { children: string }) {
  return (
    <AppText tone="muted" className="p-6 text-center">
      {children}
    </AppText>
  );
}

export function PolarScopeScreen() {
  const { width } = useWindowDimensions();
  const { status, observer: location } = useObserverLocation();
  const now = useNow(1000);
  const [numberAtTop, setNumberAtTop] = useState(0);
  const [mount, setMount] = useState<Mount>(loadMount);
  const [upsideDown, setUpsideDown] = useState(mount.upsideDown);

  const observer = useMemo(
    () => (location ? new Observer(location.latitude, location.longitude, location.height) : null),
    [location],
  );

  const selectMount = (next: Mount) => {
    setMount(next);
    setUpsideDown(next.upsideDown);
    saveMount(next);
  };

  const turnDial = (direction: 1 | -1) =>
    setNumberAtTop((n) => (n + direction * DIAL_STEP + CLOCK_HOURS) % CLOCK_HOURS);

  const header = (
    <Stack.Screen
      options={{
        title: "Polar scope",
        headerStyle: { backgroundColor: palette.char },
        headerTintColor: palette.cream,
        headerShadowVisible: false,
      }}
    />
  );

  if (!observer) {
    const text =
      status === "permission-denied"
        ? "Location access is off. Allow it in your phone's settings so Astral can work out where Polaris is."
        : status === "unavailable"
          ? "Could not get your location. Try again outside or with location turned on."
          : "Finding your location...";
    return (
      <View className="flex-1 justify-center bg-char">
        {header}
        <Message>{text}</Message>
      </View>
    );
  }

  if (observer.latitude < 0) {
    return (
      <View className="flex-1 justify-center bg-char">
        {header}
        <Message>Polar alignment for the southern hemisphere is coming later.</Message>
      </View>
    );
  }

  const year = decimalYear(now);
  const distance = polarisDistance(now, observer);
  const hourAngle = polarisHourAngle(now, observer);
  const viewAngle = polarisViewAngle(hourAngle, upsideDown);
  const reading = polarisClockReading(viewAngle, numberAtTop);

  return (
    <ScrollView
      className="flex-1 bg-char"
      contentContainerClassName="gap-3 px-4 pb-10"
      showsVerticalScrollIndicator={false}
    >
      {header}
      <View className="-mx-4">
        <PolarScopeView reticle={mount.reticle} size={width} numberAtTop={numberAtTop} polarisAngle={viewAngle} year={year} polarisDistance={distance} />
      </View>

      <View className="py-2">
        <AppText variant="overline" tone="faint">
          Put Polaris at
        </AppText>
        <AppText variant="display" className="mt-2">
          {formatClock(reading)}
        </AppText>
        {mount.ringFor && <AppText className="mt-1">{mount.ringFor({ year, distance })}</AppText>}
        <AppText variant="caption" tone="muted" className="mt-2">
          Hour angle of Polaris: {formatHourAngle(hourAngle)}
        </AppText>
      </View>

      <Divider />

      <View className="gap-3 py-2">
        <AppText variant="title">Mount</AppText>
        <View className="flex-row flex-wrap gap-2">
          {MOUNTS.map((option) => (
            <MountChip
              key={option.id}
              mount={option}
              selected={option.id === mount.id}
              onPress={() => selectMount(option)}
            />
          ))}
        </View>
      </View>

      <Divider />

      <View className="flex-row items-center justify-between gap-4 py-2">
        <View className="flex-1">
          <AppText variant="title">Number at the top</AppText>
          <AppText variant="caption" tone="faint" className="mt-1">
            {"Check it again after turning the mount's RA axis."}
          </AppText>
        </View>
        <View className="flex-row items-center gap-2">
          <StepButton icon={Minus} label="Decrease number at the top" onPress={() => turnDial(-1)} />
          <AppText variant="title" className="w-12 text-center text-xl">
            {numberAtTop === 0 ? mount.firstNumber : numberAtTop}
          </AppText>
          <StepButton icon={Plus} label="Increase number at the top" onPress={() => turnDial(1)} />
        </View>
      </View>

      <Divider />

      <View className="flex-row items-center justify-between gap-4 py-2">
        <View className="flex-1">
          <AppText variant="title">Image upside down</AppText>
          <AppText variant="caption" tone="faint" className="mt-1">
            Set by the mount. Change it only if your scope shows the sky the other way up.
          </AppText>
        </View>
        <Switch
          {...SWITCH_COLORS}
          value={upsideDown}
          onValueChange={setUpsideDown}
          accessibilityLabel="Image upside down"
        />
      </View>
    </ScrollView>
  );
}
