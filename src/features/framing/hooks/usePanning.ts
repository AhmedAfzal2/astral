import { useCallback, useMemo } from "react";
import { Gesture } from "react-native-gesture-handler";
import { useFrameCallback, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { MAX_FOV, MIN_FOV } from "../utils";

const CAMERA_FRAME_INTERVAL_MS = 1000 / 30;

export default function usePanning(
  screenWidth: number,
  onCameraFrame: (azDeg: number, altDeg: number, fovDeg: number) => void,
) {
  const azDeg = useSharedValue(180);
  const altDeg = useSharedValue(35);
  const fovDeg = useSharedValue(65);
  const pinchStartFov = useSharedValue(65);
  const lastFrameTime = useSharedValue(0);
  const cameraDirty = useSharedValue(false);
  const panActive = useSharedValue(false);
  const pinchActive = useSharedValue(false);

  const updateCameraFrame = useCallback(
    ({ timestamp }: { timestamp: number }) => {
      "worklet";

      if ((!panActive.get() && !pinchActive.get()) || !cameraDirty.get())
        return;
      if (timestamp - lastFrameTime.get() < CAMERA_FRAME_INTERVAL_MS) return;

      lastFrameTime.set(timestamp);
      cameraDirty.set(false);
      scheduleOnRN(onCameraFrame, azDeg.get(), altDeg.get(), fovDeg.get());
    },
    [
      altDeg,
      azDeg,
      cameraDirty,
      fovDeg,
      lastFrameTime,
      onCameraFrame,
      panActive,
      pinchActive,
    ],
  );
  useFrameCallback(updateCameraFrame);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .onStart(() => {
        panActive.set(true);
      })
      .onChange((e) => {
        const degPerPixel = fovDeg.get() / screenWidth;
        azDeg.set((azDeg.get() - e.changeX * degPerPixel + 360) % 360);
        altDeg.set(
          Math.max(
            -90,
            Math.min(89, altDeg.get() + e.changeY * degPerPixel),
          ),
        );
        cameraDirty.set(true);
      })
      .onFinalize(() => {
        panActive.set(false);
        scheduleOnRN(onCameraFrame, azDeg.get(), altDeg.get(), fovDeg.get());
      });

    const pinch = Gesture.Pinch()
      .onStart(() => {
        pinchActive.set(true);
        pinchStartFov.set(fovDeg.get());
      })
      .onUpdate((e) => {
        if (e.scale <= 0) return;
        fovDeg.set(
          Math.max(
            MIN_FOV,
            Math.min(MAX_FOV, pinchStartFov.get() / e.scale),
          ),
        );
        cameraDirty.set(true);
      })
      .onFinalize(() => {
        pinchActive.set(false);
        scheduleOnRN(onCameraFrame, azDeg.get(), altDeg.get(), fovDeg.get());
      });

    return Gesture.Simultaneous(pan, pinch);
  }, [
    altDeg,
    azDeg,
    cameraDirty,
    fovDeg,
    onCameraFrame,
    panActive,
    pinchActive,
    pinchStartFov,
    screenWidth,
  ]);

  const zoomBy = (factor: number) => {
    fovDeg.set(Math.max(MIN_FOV, Math.min(MAX_FOV, fovDeg.get() * factor)));
    onCameraFrame(azDeg.get(), altDeg.get(), fovDeg.get());
  };

  return { gesture, zoomBy };
}
