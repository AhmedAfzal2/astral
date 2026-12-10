import { useMemo } from "react";
import { EqjCameraBasis, ProjectedStars, SkyVectors } from "../types";
import { projectStarsToScreen } from "./starProjection";

export default function useProjectedStars(
  skyVectors: SkyVectors,
  mags: Float32Array,
  isConstellationStar: Uint8Array,
  camera: EqjCameraBasis,
  fov: number,
  screenWidth: number,
  screenHeight: number,
  maxMag: number,
): ProjectedStars {
  return useMemo(
    () =>
      projectStarsToScreen(
        skyVectors,
        mags,
        isConstellationStar,
        camera,
        fov,
        screenWidth,
        screenHeight,
        maxMag,
      ),
    [
      skyVectors,
      mags,
      isConstellationStar,
      camera,
      fov,
      screenWidth,
      screenHeight,
      maxMag,
    ],
  );
}
