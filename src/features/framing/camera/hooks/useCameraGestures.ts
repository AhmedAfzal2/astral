// features/framing/hooks/useCameraGestures.ts
import {
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";
import { SharedValue, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

interface CameraGesturesProps {
  az: SharedValue<number>;
  alt: SharedValue<number>;
  fov: SharedValue<number>;
  screenWidth: number;
  onManualPanStart?: () => void;
}

const MAX_FOV = 90;
const MIN_FOV = 1;

export default function useCameraGestures({
  az,
  alt,
  fov,
  screenWidth,
  onManualPanStart,
}: CameraGesturesProps) {
  const pinchStartFov = useSharedValue(fov.get());
  const isPanning = useSharedValue(false);

  const pan = usePanGesture({
    onActivate: () => {
      "worklet";
      isPanning.set(true);
      if (onManualPanStart) {
        scheduleOnRN(onManualPanStart);
      }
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
      if (e.scale <= 0) return;
      fov.set(
        Math.max(MIN_FOV, Math.min(MAX_FOV, pinchStartFov.get() / e.scale)),
      );
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch);

  return { gesture, isPanning };
}
