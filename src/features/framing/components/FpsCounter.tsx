import { useCallback, useState } from "react";
import { Text } from "react-native";
import {
  type SharedValue,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

interface FpsCounterProps {
  active: boolean;
  canvasRevision: SharedValue<number>;
}

export default function FpsCounter({
  active,
  canvasRevision,
}: FpsCounterProps) {
  const [fps, setFps] = useState<number | null>(null);
  const frameCount = useSharedValue(0);
  const startTimestamp = useSharedValue(0);
  const lastRevision = useSharedValue(-1);

  const publishFps = useCallback((nextFps: number) => {
    setFps(nextFps);
  }, []);

  const countFrame = useCallback(
    ({ timestamp }: { timestamp: number }) => {
      "worklet";

      const start = startTimestamp.get();
      const currentRevision = canvasRevision.get();
      if (start === 0 || timestamp - start > 1500) {
        startTimestamp.set(timestamp);
        frameCount.set(0);
        lastRevision.set(currentRevision);
        return;
      }

      const revisionDelta = Math.max(
        0,
        currentRevision - lastRevision.get(),
      );
      if (revisionDelta > 0) {
        frameCount.set(frameCount.get() + revisionDelta);
        lastRevision.set(currentRevision);
      }

      const elapsed = timestamp - start;
      if (elapsed >= 1000) {
        scheduleOnRN(
          publishFps,
          Math.round((frameCount.get() * 1000) / elapsed),
        );
        frameCount.set(0);
        startTimestamp.set(timestamp);
        lastRevision.set(currentRevision);
      }
    },
    [canvasRevision, frameCount, lastRevision, publishFps, startTimestamp],
  );

  useFrameCallback(countFrame, active);

  return (
    <Text className="text-red-500 font-mono text-xs">
      STAR FPS: {fps ?? "--"}
    </Text>
  );
}
