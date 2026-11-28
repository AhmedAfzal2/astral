import type { EnuVector, HorizontalCoordinates, Vec3 } from "../types";
import { DEG, RAD, clamp, wrap360 } from "./angles";
import { cross, dot, normalize, scale, vec3 } from "./vector";

/**
 * The phone's orientation: the world axes (east, magnetic north, up)
 * expressed in device coordinates. Together they form a rotation matrix.
 */
export type DeviceAttitude = { east: Vec3; north: Vec3; up: Vec3 };

/** Device-frame directions we care about. */
export const DEVICE_AXES = {
  /** The back camera looks out of the back of the phone: -z. */
  backCamera: vec3(0, 0, -1),
  /** The top edge of the screen (portrait): +y. */
  screenUp: vec3(0, 1, 0),
} as const;

/**
 * Builds the phone's attitude from gravity and the magnetic field (the TRIAD method,
 * same idea as Android's SensorManager.getRotationMatrix).
 *
 * Using raw vectors instead of DeviceMotion's alpha/beta/gamma avoids platform
 * differences: iOS and Android define those angles with different reference axes.
 *
 * @param gravityDown Gravity vector in device frame, pointing toward the ground (any units).
 * @param magneticField Magnetic field vector in device frame (any units).
 * @returns null when the inputs are degenerate (zero, or field parallel to gravity).
 */
export function attitudeFromGravityAndField(
  gravityDown: Vec3,
  magneticField: Vec3,
): DeviceAttitude | null {
  const up = normalize(scale(gravityDown, -1));
  if (!up) return null;
  const east = normalize(cross(magneticField, up));
  if (!east) return null;
  const north = cross(up, east);
  return { east, north, up };
}

/** Expresses a device-frame direction in the local east/north/up frame (magnetic north). */
export function deviceToEnu(attitude: DeviceAttitude, v: Vec3): EnuVector {
  return {
    east: dot(v, attitude.east),
    north: dot(v, attitude.north),
    up: dot(v, attitude.up),
  };
}

/**
 * Rotates an ENU vector from magnetic north to true north.
 * @param declinationDeg Magnetic declination, east positive (true = magnetic + declination).
 */
export function magneticToTrue(v: EnuVector, declinationDeg: number): EnuVector {
  const c = Math.cos(declinationDeg * DEG);
  const s = Math.sin(declinationDeg * DEG);
  return {
    east: v.east * c + v.north * s,
    north: v.north * c - v.east * s,
    up: v.up,
  };
}

/** Converts an ENU direction to azimuth/altitude in degrees. */
export function enuToHorizontal(v: EnuVector): HorizontalCoordinates {
  return {
    azimuth: wrap360(Math.atan2(v.east, v.north) * RAD),
    altitude: Math.asin(clamp(v.up, -1, 1)) * RAD,
  };
}
