// features/framing/hooks/useTimeSimulation.ts
import { useCallback } from "react";
import {
  SharedValue,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";

const MIN_INTERVAL_MS = 1000 / 60; // ~16.67 ms (60 FPS) when zoomed in
const MAX_INTERVAL_MS = 1000 / 10; // 100 ms (10 FPS) when zoomed out

export function useTimeSimulation(
  currentTime: SharedValue<number>,
  fov: SharedValue<number>,
) {
  const timeSpeed = useSharedValue(1);
  const pendingDtMs = useSharedValue(0);

  useFrameCallback((frameInfo) => {
    "worklet";
    const speed = timeSpeed.get();
    if (speed === 0 || frameInfo.timeSincePreviousFrame == null) return;

    // Accumulate real elapsed time even on skipped frames
    const nextPending = pendingDtMs.get() + frameInfo.timeSincePreviousFrame;

    // Map FOV [20°, 90°] -> interval [16.67 ms, 100 ms]
    const t = Math.max(0, Math.min(1, (fov.get() - 20) / (90 - 20)));
    const targetIntervalMs =
      MIN_INTERVAL_MS + t * (MAX_INTERVAL_MS - MIN_INTERVAL_MS);

    if (nextPending < targetIntervalMs) {
      pendingDtMs.set(nextPending);
      return;
    }

    // Flush the full accumulated elapsed time so clock speed stays accurate
    pendingDtMs.set(0);
    currentTime.set(currentTime.get() + nextPending * speed);
  });

  const setSpeed = useCallback(
    (speed: number) => {
      pendingDtMs.set(0);
      timeSpeed.set(speed);
    },
    [pendingDtMs, timeSpeed],
  );

  return { timeSpeed, setSpeed };
}
