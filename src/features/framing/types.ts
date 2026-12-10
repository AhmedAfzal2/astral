import type { RotationMatrix, Vec3 } from "@/features/framing/sensors";

export interface StarCatalog {
  count: number;
  skyVectors: SkyVectors;
  mags: Float32Array;
  hips: Uint32Array; // 0 = no HIP id
  tints: Uint8Array; // 0..4
  lines: Uint16Array; // idxA, idxB...
  isConstellationStar: Uint8Array;
  getName: (index: number) => string;
}

// all in degrees
export interface CameraFrame {
  az: number;
  alt: number;
  fov: number;
}

// Camera axes in East-North-Up, same as useRotationMatrix
export type CameraBasis = Pick<RotationMatrix, "r" | "u" | "f">;

export interface EQSkyVectors {
  xs: Float32Array;
  ys: Float32Array;
  zs: Float32Array;
}

export interface SkyVectors {
  easts: Float32Array;
  norths: Float32Array;
  ups: Float32Array;
}

export interface ProjectedStars {
  xs: Float32Array;
  ys: Float32Array;
  radii: Float32Array;
}

export interface EqjCameraBasis {
  f: Vec3;
  r: Vec3;
  u: Vec3;
}
