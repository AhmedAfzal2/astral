import { useCallback, useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, useWindowDimensions, View } from "react-native";
import { useIsFocused } from "expo-router";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  type EquatorialPointing,
  formatDec,
  formatRA,
  horizonFrame,
  useEquatorialPointing,
} from "@/features/framing/sensors";
import { Crosshair, Readout } from "./components/Crosshair";
import { ModeToggle, type SkyViewMode } from "./components/ModeToggle";
import { SkyImageLayer } from "./components/SkyImageLayer";
import { SKY_VIEW_CONFIG } from "./config";
import { useSkyGestures } from "./hooks/useSkyGestures";
import { blendAngle, type HorizonAxes, levelPositionAngle } from "./math/projection";

const READOUT_INTERVAL_MS = 100;
/** Duration of the turn from the phone's tilt to a level horizon when entering manual mode. */
const LEVEL_ROTATE_MS = 300;
/** The sky turns ~0.004° per second, so updating the horizon axes once a second is plenty. */
const HORIZON_UPDATE_MS = 1000;

/**
 * Stellarium-style window onto the sky.
 * - Sensors mode (default): point the phone and the sky follows, rotated like the phone.
 * - Manual mode: starting a drag (or the sensor button) switches to it. As in Stellarium, the
 *   view turns so the horizon is level and stays level; dragging sideways turns along the
 *   horizon and dragging up/down changes altitude. Until the location is known it is north-up.
 * - Pinch zooms in both modes and never changes the mode. The sensor button switches back.
 * Uses the sensors module only through its public API.
 *
 * GestureHandlerRootView wraps only this screen, so the app's shared root layout is untouched.
 */
export function SkyViewScreen() {
  // The window size excludes Android's system bars while this view fills the whole screen, so
  // centering on it put the target ~35 dp above the crosshair. Use the measured view size instead.
  const window = useWindowDimensions();
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLayout({ width, height });
  }, []);
  const [mode, setMode] = useState<SkyViewMode>("sensors");
  const modeRef = useRef<SkyViewMode>(mode);

  const ra = useSharedValue(0);
  const dec = useSharedValue(0);
  /** The phone's rotation (sensors mode); frozen at the switch in manual mode. */
  const positionAngle = useSharedValue(0);
  const fieldOfView = useSharedValue<number>(SKY_VIEW_CONFIG.fieldOfViewDegrees);
  const horizon = useSharedValue<HorizonAxes | null>(null);
  /** 0 = phone's rotation, 1 = level horizon. Animated when entering manual mode. */
  const levelBlend = useSharedValue(0);
  /** Last defined level angle; kept while looking straight up or down, where it is undefined. */
  const levelAngle = useSharedValue<number | null>(null);

  useAnimatedReaction(
    () => {
      const axes = horizon.get();
      return axes ? levelPositionAngle(ra.get(), dec.get(), axes.zenith) : null;
    },
    (level) => {
      if (level !== null) levelAngle.set(level);
    },
  );

  const displayedAngle = useDerivedValue(() => {
    const blend = levelBlend.get();
    if (blend === 0) return positionAngle.get();
    return blendAngle(positionAngle.get(), levelAngle.get() ?? 0, blend);
  });

  const setModeNow = useCallback(
    (next: SkyViewMode) => {
      // Update the ref first so no late sensor sample overrides what follows.
      modeRef.current = next;
      setMode(next);
      levelBlend.set(next === "manual" ? withTiming(1, { duration: LEVEL_ROTATE_MS }) : 0);
    },
    [levelBlend],
  );

  /** A drag takes control from the sensors. */
  const onDragStart = useCallback(() => {
    if (modeRef.current === "sensors") setModeNow("manual");
  }, [setModeNow]);

  // ~60 Hz: write straight into shared values (UI thread animates, React does not re-render).
  // In manual mode sensor updates are ignored, so the view stays where the finger left it.
  const onPointing = useCallback(
    (p: EquatorialPointing) => {
      if (modeRef.current !== "sensors") return;
      ra.set(p.ra);
      dec.set(p.dec);
      positionAngle.set(p.positionAngle);
    },
    [ra, dec, positionAngle],
  );

  const isFocused = useIsFocused();
  const { status, pointing, observer } = useEquatorialPointing({ onPointing, enabled: isFocused });

  useEffect(() => {
    if (!observer || !isFocused) return;
    const update = () => horizon.set(horizonFrame(observer, new Date()));
    update();
    const id = setInterval(update, HORIZON_UPDATE_MS);
    return () => clearInterval(id);
  }, [observer, isFocused, horizon]);

  const gesture = useSkyGestures({
    ra,
    dec,
    positionAngle: displayedAngle,
    horizon,
    fieldOfView,
    screenWidth: layout?.width ?? window.width,
    onDragStart,
  });
  const readout = useReadout(ra, dec, fieldOfView);

  const hasPosition = pointing !== null || mode === "manual";

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={gesture}>
        <View className="flex-1 bg-black" collapsable={false} onLayout={onLayout}>
          {layout && (
            <SkyImageLayer
              ra={ra}
              dec={dec}
              positionAngle={displayedAngle}
              source={SKY_VIEW_CONFIG.image}
              screenWidth={layout.width}
              screenHeight={layout.height}
              tileWidth={SKY_VIEW_CONFIG.tileWidth}
              fieldOfView={fieldOfView}
            />
          )}
          <Crosshair />
          <ModeToggle mode={mode} onChange={setModeNow} />
          <Readout
            lines={
              hasPosition
                ? [
                    `RA ${formatRA(readout.ra, "minutes")}   Dec ${formatDec(readout.dec, "minutes")}`,
                    `${mode === "sensors" ? "Sensors" : "Manual"} · FOV ${readout.fieldOfView.toFixed(1)}°`,
                  ]
                : [`Waiting for sensors… (${status})`]
            }
          />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

/** Copies the shared values into React state a few times per second for the text readout. */
function useReadout(
  ra: { get(): number },
  dec: { get(): number },
  fieldOfView: { get(): number },
) {
  const [readout, setReadout] = useState<{ ra: number; dec: number; fieldOfView: number }>({
    ra: 0,
    dec: 0,
    fieldOfView: SKY_VIEW_CONFIG.fieldOfViewDegrees,
  });
  useEffect(() => {
    const id = setInterval(
      () => setReadout({ ra: ra.get(), dec: dec.get(), fieldOfView: fieldOfView.get() }),
      READOUT_INTERVAL_MS,
    );
    return () => clearInterval(id);
  }, [ra, dec, fieldOfView]);
  return readout;
}
