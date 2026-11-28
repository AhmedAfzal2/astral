import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { useSharedValue, withTiming } from "react-native-reanimated";
import { type EquatorialPointing, useEquatorialPointing } from "@/features/framing/sensors";
import { Crosshair, Readout } from "./components/Crosshair";
import { ModeToggle, type SkyViewMode } from "./components/ModeToggle";
import { SkyImageLayer } from "./components/SkyImageLayer";
import { SKY_VIEW_CONFIG } from "./config";
import { useSkyGestures } from "./hooks/useSkyGestures";

const READOUT_INTERVAL_MS = 100;
/** Duration of the rotate-to-north-up animation when entering manual mode. */
const MANUAL_ROTATE_MS = 300;

/**
 * Stellarium-style window onto the sky.
 * - Sensors mode: point the phone and the sky follows.
 * - Manual mode: drag to look around. Pinch zooms in both modes.
 * Uses the sensors module only through its public API.
 *
 * GestureHandlerRootView wraps only this screen, so the app's shared root layout is untouched.
 */
export function SkyViewScreen() {
  const { width, height } = useWindowDimensions();
  const [mode, setMode] = useState<SkyViewMode>("sensors");
  const modeRef = useRef<SkyViewMode>(mode);

  const ra = useSharedValue(0);
  const dec = useSharedValue(0);
  const positionAngle = useSharedValue(0);
  const fieldOfView = useSharedValue<number>(SKY_VIEW_CONFIG.fieldOfViewDegrees);

  const changeMode = useCallback(
    (next: SkyViewMode) => {
      // Update the ref first so no late sensor sample overrides the animation below.
      modeRef.current = next;
      setMode(next);
      if (next === "manual") {
        // Manual mode is a standard north-up star chart. Rotate the short way round
        // (e.g. 350° → 360°, not 350° → 0°); 360° and 0° look identical.
        const target = positionAngle.get() > 180 ? 360 : 0;
        positionAngle.set(withTiming(target, { duration: MANUAL_ROTATE_MS }));
      }
      // Sensors mode needs nothing: the next sensor sample sets the real orientation.
    },
    [positionAngle],
  );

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

  const { status, pointing } = useEquatorialPointing({ onPointing });
  const gesture = useSkyGestures({
    ra,
    dec,
    positionAngle,
    fieldOfView,
    manual: mode === "manual",
    screenWidth: width,
  });
  const readout = useReadout(ra, dec, fieldOfView);

  const hasPosition = pointing !== null || mode === "manual";

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={gesture}>
        <View className="flex-1 bg-black" collapsable={false}>
          <SkyImageLayer
            ra={ra}
            dec={dec}
            positionAngle={positionAngle}
            source={SKY_VIEW_CONFIG.image}
            screenWidth={width}
            screenHeight={height}
            tileWidth={SKY_VIEW_CONFIG.tileWidth}
            fieldOfView={fieldOfView}
          />
          <Crosshair />
          <ModeToggle mode={mode} onChange={changeMode} />
          <Readout
            lines={
              hasPosition
                ? [
                    `RA ${formatHours(readout.ra)}   Dec ${formatDegrees(readout.dec)}`,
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

const pad = (n: number) => String(n).padStart(2, "0");

function formatHours(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  return `${pad(Math.floor(totalMinutes / 60) % 24)}h ${pad(totalMinutes % 60)}m`;
}

function formatDegrees(deg: number): string {
  const totalMinutes = Math.round(Math.abs(deg) * 60);
  return `${deg < 0 ? "-" : "+"}${pad(Math.floor(totalMinutes / 60))}° ${pad(totalMinutes % 60)}′`;
}
