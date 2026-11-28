import type { Vec3 } from "../types";
import type { DeviceAttitude } from "./orientation";
import { cross, dot, length, normalize, scale, sub, vec3 } from "./vector";

const add = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);

/**
 * Gyroscope + gravity + magnetometer sensor fusion (Mahony-style complementary filter).
 *
 * - The gyroscope drives the attitude: smooth and lag-free, but drifts slowly.
 * - Gravity and the magnetometer pull it back toward the true attitude.
 * - A gyro bias estimate is learned, so uncalibrated gyros (e.g. iOS raw data) also work.
 * - Stillness detection: while the phone is still, gravity is a clean reference, so tilt is
 *   corrected fast (quick settling) and the gyro bias is learned. While moving, corrections
 *   are gentle (smooth motion) and bias learning pauses (handling can't corrupt it).
 *
 * Pure math, no React/Expo: can be tested with synthetic data.
 */

export type FusionState = {
  attitude: DeviceAttitude;
  /** Estimated gyroscope bias in rad/s (device frame). Subtracted from readings. */
  gyroBias: Vec3;
  /** How long the phone has been continuously still, in seconds. */
  stillSeconds: number;
};

export type FusionGains = {
  /** Correction speed while moving (1/s), for both tilt and heading. ~1/time-constant. */
  correctionGain: number;
  /** Tilt (gravity) correction speed while still (1/s). High = fast settling. */
  stillTiltGain: number;
  /** Heading (magnetometer) correction speed while still (1/s). Moderate: the magnetometer is noisy. */
  stillHeadingGain: number;
  /** How fast the gyro bias is learned while still (1/s²). Small. */
  biasGain: number;
  /** Rotation rate below which the phone counts as still (rad/s). */
  stillRateThreshold: number;
  /** How long the rate must stay below the threshold before the phone counts as still (s). */
  stillDurationSeconds: number;
};

export type FusionMeasurement = {
  /** Measured "up" direction in device frame (unit), from gravity. */
  up: Vec3;
  /** Measured magnetic north in device frame (unit, horizontal), or null to ignore the magnetometer. */
  north: Vec3 | null;
};

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

export function initFusion(attitude: DeviceAttitude): FusionState {
  return { attitude, gyroBias: ZERO, stillSeconds: 0 };
}

/** True when the filter currently treats the phone as still. */
export function isStill(state: FusionState, gains: FusionGains): boolean {
  return state.stillSeconds >= gains.stillDurationSeconds;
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
  const corrected = sub(gyro, state.gyroBias);

  const stillSeconds =
    length(corrected) < gains.stillRateThreshold ? state.stillSeconds + dt : 0;
  const still = stillSeconds >= gains.stillDurationSeconds;

  // Error = rotation that would bring the estimate onto the measurement.
  // Gravity corrects tilt; the magnetometer corrects heading only (projected on "up"),
  // so magnetic disturbances can never tilt the attitude.
  const tiltError = cross(measurement.up, up);
  const headingError = measurement.north
    ? scale(up, dot(cross(measurement.north, north), up))
    : ZERO;

  const tiltGain = still ? gains.stillTiltGain : gains.correctionGain;
  const headingGain = still ? gains.stillHeadingGain : gains.correctionGain;

  const gyroBias = still
    ? sub(state.gyroBias, scale(add(tiltError, headingError), gains.biasGain * dt))
    : state.gyroBias;
  const rate = add(
    corrected,
    add(scale(tiltError, tiltGain), scale(headingError, headingGain)),
  );

  // World axes seen from the device rotate opposite to the device: dw/dt = -rate × w.
  const angle = length(rate) * dt;
  const axis = normalize(rate);
  if (!axis || angle === 0) return { attitude: state.attitude, gyroBias, stillSeconds };

  return {
    attitude: orthonormalize({
      east: rotate(east, axis, -angle),
      north: rotate(north, axis, -angle),
      up: rotate(up, axis, -angle),
    }),
    gyroBias,
    stillSeconds,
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
