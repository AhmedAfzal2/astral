import type { Vec3 } from "../types";
import type { DeviceAttitude } from "./orientation";
import { cross, dot, length, normalize, scale, sub, vec3 } from "./vector";

const add = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);

/**
 * Gyroscope + gravity + magnetometer sensor fusion (Mahony-style complementary filter).
 *
 * - The gyroscope drives the attitude: smooth and lag-free, but drifts slowly.
 * - Gravity and the magnetometer pull it back toward the true attitude over a few seconds.
 * - A gyro bias estimate is learned, so uncalibrated gyros (e.g. iOS raw data) also work.
 *
 * Pure math, no React/Expo: can be tested with synthetic data.
 */

export type FusionState = {
  attitude: DeviceAttitude;
  /** Estimated gyroscope bias in rad/s (device frame). Subtracted from readings. */
  gyroBias: Vec3;
};

export type FusionGains = {
  /** How fast gravity/magnetometer correct the gyro, in 1/s. ~1/time-constant. */
  correctionGain: number;
  /** How fast the gyro bias is learned, in 1/s². Small. */
  biasGain: number;
};

export type FusionMeasurement = {
  /** Measured "up" direction in device frame (unit), from gravity. */
  up: Vec3;
  /** Measured magnetic north in device frame (unit, horizontal), or null to ignore the magnetometer. */
  north: Vec3 | null;
};

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

export function initFusion(attitude: DeviceAttitude): FusionState {
  return { attitude, gyroBias: ZERO };
}

/**
 * Advances the filter by one gyroscope sample.
 * @param gyro Angular rate in rad/s, device frame (Expo Gyroscope; same axes on iOS and Android).
 * @param dt Seconds since the previous gyro sample.
 */
export function fuseStep(
  state: FusionState,
  gyro: Vec3,
  dt: number,
  measurement: FusionMeasurement,
  gains: FusionGains,
): FusionState {
  const { east, north, up } = state.attitude;

  // Error = rotation that would bring the estimate onto the measurement.
  // Gravity corrects tilt; the magnetometer corrects heading only (projected on "up"),
  // so magnetic disturbances can never tilt the attitude.
  let error = cross(measurement.up, up);
  if (measurement.north) {
    const headingError = cross(measurement.north, north);
    error = add(error, scale(up, dot(headingError, up)));
  }

  const gyroBias = sub(state.gyroBias, scale(error, gains.biasGain * dt));
  const rate = add(sub(gyro, gyroBias), scale(error, gains.correctionGain));

  // World axes seen from the device rotate opposite to the device: dw/dt = -rate × w.
  const angle = length(rate) * dt;
  const axis = normalize(rate);
  if (!axis || angle === 0) return { attitude: state.attitude, gyroBias };

  return {
    attitude: orthonormalize({
      east: rotate(east, axis, -angle),
      north: rotate(north, axis, -angle),
      up: rotate(up, axis, -angle),
    }),
    gyroBias,
  };
}

/** Rodrigues rotation of `v` about unit `axis` by `angle` radians. */
function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(
    add(scale(v, c), scale(cross(axis, v), s)),
    scale(axis, dot(axis, v) * (1 - c)),
  );
}

/** Removes accumulated rounding so the three axes stay perpendicular unit vectors. */
function orthonormalize({ east, up }: DeviceAttitude): DeviceAttitude {
  const u = normalize(up) ?? up;
  const e = normalize(sub(east, scale(u, dot(u, east)))) ?? east;
  return { east: e, north: cross(u, e), up: u };
}
