/* eslint-disable react-hooks/immutability */
import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { SharedValue, useDerivedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { EqjCameraBasis, StarCatalog } from "../../types";
import { buildPathsWorklet } from "../utils/projection";

export function useSkyPaths(
  catalog: StarCatalog | null,
  eqjCamera: SharedValue<EqjCameraBasis>,
  fov: SharedValue<number>,
  onFps?: (fps: number) => void,
) {
  const { width, height } = useWindowDimensions();

  const fpsRef = useMemo(() => ({ count: 0, lastTime: 0 }), []);

  // Runs 100% on the UI thread whenever eqjCamera or fov changes
  const skyData = useDerivedValue(() => {
    if (onFps) {
      const now = performance.now();
      if (fpsRef.lastTime === 0) fpsRef.lastTime = now;
      fpsRef.count += 1;
      const elapsed = now - fpsRef.lastTime;
      if (elapsed >= 1000) {
        const fps = Math.round((fpsRef.count * 1000) / elapsed);
        fpsRef.count = 0;
        fpsRef.lastTime = now;
        scheduleOnRN(onFps, fps);
      }
    }
    return buildPathsWorklet(
      catalog,
      eqjCamera.value,
      fov.value,
      width,
      height,
    );
  }, [catalog, width, height, onFps]);

  // Individual DerivedValues so Skia <Path> components bind directly on the GPU/UI thread
  const constellationPath = useDerivedValue(
    () => skyData.value.constellationPath,
  );
  const starPath0 = useDerivedValue(() => skyData.value.starPaths[0]);
  const starPath1 = useDerivedValue(() => skyData.value.starPaths[1]);
  const starPath2 = useDerivedValue(() => skyData.value.starPaths[2]);
  const starPath3 = useDerivedValue(() => skyData.value.starPaths[3]);
  const starPath4 = useDerivedValue(() => skyData.value.starPaths[4]);

  return {
    constellationPath,
    starPaths: [starPath0, starPath1, starPath2, starPath3, starPath4],
  };
}
