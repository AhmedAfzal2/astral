import type { EnuVector } from "../types";

/** Unit quaternion rotating device axes into East-North-Up. */
export type Quaternion = { w: number; x: number; y: number; z: number };

export type CameraAxes = { r: EnuVector; u: EnuVector; f: EnuVector };

export function axesFromQuaternion({ w, x, y, z }: Quaternion): CameraAxes {
  "worklet";
  return {
    r: { east: 1 - 2 * (y * y + z * z), north: 2 * (x * y + w * z), up: 2 * (x * z - w * y) },
    u: { east: 2 * (x * y - w * z), north: 1 - 2 * (x * x + z * z), up: 2 * (y * z + w * x) },
    f: { east: -2 * (x * z + w * y), north: -2 * (y * z - w * x), up: -(1 - 2 * (x * x + y * y)) },
  };
}
