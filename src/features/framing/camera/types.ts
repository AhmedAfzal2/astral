import { RotationMatrix } from "../sensors/types";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// ------------ CAMERA ------------
// all in degrees
export interface PanCamera {
  az: number;
  alt: number;
  fov: number;
}

export type EnuCameraBasis = Pick<RotationMatrix, "r" | "u" | "f">;

export interface EqjCameraBasis {
  f: Vec3;
  r: Vec3;
  u: Vec3;
}

// ------------ PROJECTION ------------
export interface ProjectedStar {
  x: number;
  y: number;
  onScreen: boolean;
  radius: number; // -1 if off-screen or too dim to draw as a dot
}

export interface LabelStar {
  index: number;
  x: number;
  y: number;
  text: string;
}
