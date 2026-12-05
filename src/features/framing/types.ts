import type { RotationMatrix } from "@/features/framing/sensors";

export interface StarCatalog {
  count: number;
  ras: Float32Array;
  decs: Float32Array;
  mags: Float32Array;
  hips: Uint32Array; // 0 = no HIP id
  tints: Uint8Array; // 0..4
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

export interface SkyVectors {
  xs: Float32Array;
  ys: Float32Array;
  zs: Float32Array;
}

export interface ProjectedStars {
  count: number;
  indices: Uint16Array;
  xs: Float32Array;
  ys: Float32Array;
  radii: Float32Array;
}
