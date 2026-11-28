import { usePanGesture, usePinchGesture, useSimultaneousGestures } from "react-native-gesture-handler";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SKY_VIEW_CONFIG } from "../config";
import { wrap } from "../math/projection";

type Params = {
  ra: SharedValue<number>;
  dec: SharedValue<number>;
  positionAngle: SharedValue<number>;
  /** Degrees of sky across the screen width (zoom). */
  fieldOfView: SharedValue<number>;
  screenWidth: number;
  /** Called (on the JS thread) when a finger drag starts. The screen switches to manual mode. */
  onDragStart: () => void;
  /** Called (on the JS thread) when the finger lifts after a drag. */
  onDragEnd: () => void;
};

function clamp(value: number, min: number, max: number): number {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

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
  fieldOfView,
  screenWidth,
  onDragStart,
  onDragEnd,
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
      const pixelsPerDegree = screenWidth / fieldOfView.get();
      // The image is rotated by the position angle on screen; undo that rotation
      // so the drag is expressed in image (north-up, east-left) directions.
      const pa = (positionAngle.get() * Math.PI) / 180;
      const imageX = event.changeX * Math.cos(pa) + event.changeY * Math.sin(pa);
      const imageY = -event.changeX * Math.sin(pa) + event.changeY * Math.cos(pa);
      // Content follows the finger: dragging right reveals sky further east (higher RA).
      ra.set(wrap(ra.get() + imageX / (15 * pixelsPerDegree), 24));
      dec.set(clamp(dec.get() + imageY / pixelsPerDegree, -90, 90));
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(onDragEnd);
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
