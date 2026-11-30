import { usePanGesture, usePinchGesture, useSimultaneousGestures } from "react-native-gesture-handler";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SKY_VIEW_CONFIG } from "../config";
import { clamp, type HorizonAxes, panStep } from "../math/projection";

type Params = {
  ra: SharedValue<number>;
  dec: SharedValue<number>;
  /** The rotation currently displayed (read-only here). */
  positionAngle: Readonly<SharedValue<number>>;
  /** The horizon axes; while known, drags follow the horizon (azimuth/altitude). */
  horizon: Readonly<SharedValue<HorizonAxes | null>>;
  /** Degrees of sky across the screen width (zoom). */
  fieldOfView: SharedValue<number>;
  screenWidth: number;
  /** Called (on the JS thread) when a finger drag starts. */
  onDragStart: () => void;
};

/**
 * Stellarium-style gestures:
 * - Drag pans the sky. Starting a drag hands control from the sensors to the finger.
 * - Pinch zooms in any mode and never changes the mode.
 * Callbacks are worklets: they run on the UI thread and write shared values directly.
 */
export function useSkyGestures({
  ra,
  dec,
  positionAngle,
  horizon,
  fieldOfView,
  screenWidth,
  onDragStart,
}: Params) {
  const { minFieldOfViewDegrees, maxFieldOfViewDegrees } = SKY_VIEW_CONFIG;

  const pan = usePanGesture({
    maxPointers: 1, // two fingers = pinch, not pan
    onActivate: () => {
      "worklet";
      scheduleOnRN(onDragStart);
    },
    onUpdate: (event) => {
      "worklet";
      const next = panStep(
        ra.get(),
        dec.get(),
        event.changeX,
        event.changeY,
        screenWidth / fieldOfView.get(),
        positionAngle.get(),
        horizon.get(),
      );
      ra.set(next.ra);
      dec.set(next.dec);
    },
  });

  const pinch = usePinchGesture({
    onUpdate: (event) => {
      "worklet";
      // Fingers apart (scaleChange > 1) = zoom in = fewer degrees on screen.
      fieldOfView.set(
        clamp(fieldOfView.get() / event.scaleChange, minFieldOfViewDegrees, maxFieldOfViewDegrees),
      );
    },
  });

  return useSimultaneousGestures(pan, pinch);
}
