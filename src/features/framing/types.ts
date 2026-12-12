import type { RotationMatrix } from "@/features/framing/sensors";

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

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// all in degrees
export interface PanCamera {
  az: number;
  alt: number;
  fov: number;
}

export interface EqjCameraBasis {
  f: Vec3;
  r: Vec3;
  u: Vec3;
}

// Camera axes in East-North-Up, same as useRotationMatrix
export type EnuCameraBasis = Pick<RotationMatrix, "r" | "u" | "f">;

export interface SkyVectors {
  easts: Float32Array;
  norths: Float32Array;
  ups: Float32Array;
}

export interface ProjectedStars {
  count: number;
  indices: Uint16Array;
  xs: Float32Array;
  ys: Float32Array;
  radii: Float32Array;
}
