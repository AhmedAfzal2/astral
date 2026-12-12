// features/framing/hooks/useCameraGestures.ts
import {
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";
import { SharedValue, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { MAX_FOV, MIN_FOV } from "../config";

interface CameraGesturesProps {
  az: SharedValue<number>;
  alt: SharedValue<number>;
  fov: SharedValue<number>;
  screenWidth: number;
  screenHeight: number;
  onManualPanStart?: () => void;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export default function useCameraGestures({
  az,
  alt,
  fov,
  screenWidth,
  screenHeight,
  onManualPanStart,
}: CameraGesturesProps) {
  const pinchStartFov = useSharedValue(fov.get());
  const isPanning = useSharedValue(false);

  const pan = usePanGesture({
    maxPointers: 1,
    onActivate: () => {
      "worklet";
      isPanning.set(true);
      if (onManualPanStart) scheduleOnRN(onManualPanStart);
    },
    onUpdate: (e) => {
      "worklet";
      if (screenWidth <= 0) return;
      const degPerPixel = fov.get() / screenWidth;

      az.set((az.get() - e.changeX * degPerPixel + 360) % 360);
      alt.set(
        Math.max(-90, Math.min(89.9, alt.get() + e.changeY * degPerPixel)),
      );
    },
    onFinalize: () => {
      "worklet";
      isPanning.set(false);
    },
  });

  const pinch = usePinchGesture({
    onActivate: () => {
      "worklet";
      pinchStartFov.set(fov.get());
    },
    onUpdate: (e) => {
      "worklet";
      // its complicated because it zooms towards the center of the pinch instead of the cneter of the screen
      if (e.scale <= 0 || screenWidth <= 0) return;

      const oldFov = fov.get();
      const newFov = Math.max(
        MIN_FOV,
        Math.min(MAX_FOV, pinchStartFov.get() / e.scale),
      );
      if (newFov === oldFov) return;

      const cx = screenWidth * 0.5;
      const cy = screenHeight * 0.5;
      const dx = e.focalX - cx;
      const dy = e.focalY - cy;

      const oldFocalPx = cx / Math.tan(oldFov * DEG2RAD * 0.5);
      const newFocalPx = cx / Math.tan(newFov * DEG2RAD * 0.5);

      const dThetaX =
        (Math.atan(dx / oldFocalPx) - Math.atan(dx / newFocalPx)) * RAD2DEG;
      const dThetaY =
        (Math.atan(dy / oldFocalPx) - Math.atan(dy / newFocalPx)) * RAD2DEG;

      const curAlt = alt.get();
      const cosAlt = Math.max(0.15, Math.cos(curAlt * DEG2RAD));

      az.set((az.get() + dThetaX / cosAlt + 360) % 360);
      alt.set(Math.max(-90, Math.min(89.9, curAlt - dThetaY)));
      fov.set(newFov);
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch);

  return { gesture, isPanning };
}
