/* eslint-disable react-hooks/immutability */
// This file is very optimized so the code is confusing and unreadable
import { Skia, SkPath, SkPathBuilder } from "@shopify/react-native-skia";
import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { SharedValue, useDerivedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { StarCatalog } from "../../catalog/starReader";
import { TINT_COLORS } from "../config";
import { EqjCameraBasis, ProjectedStar } from "../types";
import { buildPathsWorklet } from "../utils/projection";

export interface ScratchPaths {
  starBuilders: SkPathBuilder[];
  constellationBuilder: SkPathBuilder;
  starOut: ProjectedStar;
}

export interface Paths {
  starPaths: SkPath[];
  constellationPath: SkPath;
}

interface PrevPaths {
  prevFrame: Paths | null;
  prevPrevFrame: Paths | null;
}

export default function useSkyPaths(
  catalog: StarCatalog | null,
  eqjCamera: SharedValue<EqjCameraBasis>,
  fov: SharedValue<number>,
  onFps?: (fps: number) => void,
) {
  const { width, height } = useWindowDimensions();

  // part of an fps counter for debugging
  const fpsRef = useMemo(() => ({ count: 0, lastTime: 0 }), []);

  // to avoid reallocating builders every frame
  const scratch = useMemo(() => {
    return {
      starBuilders: TINT_COLORS.map(() => Skia.PathBuilder.Make()),
      constellationBuilder: Skia.PathBuilder.Make(),
      starOut: { x: 0, y: 0, radius: -1 } as ProjectedStar,
    };
  }, []);

  // to dispose of older build paths
  const prevPaths: PrevPaths = useMemo(() => {
    return { prevFrame: null, prevPrevFrame: null };
  }, []);

  // Runs on the UI thread whenever eqjCamera or fov changes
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

    const newPaths = buildPathsWorklet(
      catalog,
      eqjCamera.value,
      fov.value,
      width,
      height,
      scratch,
    );

    // dispose of paths build two frames ago
    if (prevPaths.prevPrevFrame) {
      prevPaths.prevPrevFrame.constellationPath.dispose();
      for (let i = 0; i < prevPaths.prevPrevFrame.starPaths.length; i++)
        prevPaths.prevPrevFrame.starPaths[i].dispose();
    }

    prevPaths.prevPrevFrame = prevPaths.prevFrame;
    prevPaths.prevFrame = newPaths;

    return newPaths;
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
