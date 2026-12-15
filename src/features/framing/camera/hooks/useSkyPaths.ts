/* eslint-disable react-hooks/immutability */
// This file is very optimized so the code is confusing and unreadable
import {
  matchFont,
  Skia,
  SkPaint,
  SkPath,
  SkPathBuilder,
  SkPicture,
  SkPictureRecorder,
  useFont,
} from "@shopify/react-native-skia";
import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { SharedValue, useDerivedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { StarCatalog, StarTiles } from "../../catalog/starReader";
import { EqjCameraBasis, ProjectedStar } from "../types";
import { buildPathsWorklet } from "../utils/projection";
import { createStarBatch, StarBatch, StarSprites } from "../utils/starBatch";

export interface ScratchPaths {
  starBatch: StarBatch;
  constellationBuilder: SkPathBuilder;
  starOut: ProjectedStar;
  labelRecorder: SkPictureRecorder;
  labelPaint: SkPaint;
}

export interface Paths {
  stars: StarSprites;
  constellationPath: SkPath;
  labelPicture: SkPicture;
}

const backupFont = matchFont();

export default function useSkyPaths(
  catalog: StarCatalog | null,
  tiles: StarTiles | null,
  eqjCamera: SharedValue<EqjCameraBasis>,
  fov: SharedValue<number>,
  onFps?: (fps: number) => void,
) {
  const { width, height } = useWindowDimensions();

  // part of an fps counter for debugging
  const fpsRef = useMemo(() => ({ count: 0, lastTime: 0 }), []);

  const font = useFont(require("@/assets/fonts/Inter.ttf"), 11);

  // to avoid reallocating every frame
  const scratch = useMemo<ScratchPaths>(() => {
    const labelRecorder = Skia.PictureRecorder();
    const labelPaint = Skia.Paint();
    labelPaint.setColor(Skia.Color("#f08"));
    return {
      starBatch: createStarBatch(),
      constellationBuilder: Skia.PathBuilder.Make(),
      starOut: { x: 0, y: 0, onScreen: false, radius: -1 } as ProjectedStar,
      labelRecorder,
      labelPaint,
    };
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

    return buildPathsWorklet(
      catalog,
      tiles,
      eqjCamera.value,
      fov.value,
      width,
      height,
      scratch,
      font ?? backupFont,
    );
  }, [catalog, tiles, font, width, height, onFps]);

  // Individual DerivedValues so Skia <Path> components bind directly on the GPU/UI thread
  const constellationPath = useDerivedValue(
    () => skyData.value.constellationPath,
  );
  const starTransforms = useDerivedValue(() => skyData.value.stars.transforms);
  const starSprites = useDerivedValue(() => skyData.value.stars.sprites);
  const labelPicture = useDerivedValue(() => skyData.value.labelPicture);

  return {
    constellationPath,
    starTransforms,
    starSprites,
    labelPicture,
  };
}
