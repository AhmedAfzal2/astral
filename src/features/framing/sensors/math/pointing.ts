import type {
  EnuVector,
  EquatorialPointing,
  HorizontalPointing,
  ObserverLocation,
  RotationMatrix,
  SkyPointing,
} from "../types";
import { horizontalToEquatorial } from "./equatorial";
import {
  DEVICE_AXES,
  type DeviceAttitude,
  deviceToEnu,
  enuToHorizontal,
  horizontalRoll,
  magneticToTrue,
} from "./orientation";

/** Camera direction and screen-up direction in the local frame, referenced to true north. */
function cameraVectors(
  attitude: DeviceAttitude,
  declinationDeg: number,
): { boresight: EnuVector; screenUp: EnuVector } {
  return {
    boresight: magneticToTrue(deviceToEnu(attitude, DEVICE_AXES.backCamera), declinationDeg),
    screenUp: magneticToTrue(deviceToEnu(attitude, DEVICE_AXES.screenUp), declinationDeg),
  };
}

/**
 * device attitude → rotation matrix (true-north ENU). Needs no location
 * (declination 0 = magnetic north).
 */
export function computeRotationMatrix(
  attitude: DeviceAttitude,
  declinationDeg: number,
  date: Date,
): RotationMatrix {
  const { boresight: f, screenUp: u } = cameraVectors(attitude, declinationDeg);
  // Device axes are right-handed: x = y × z = u × (−f) = f × u.
  const r: EnuVector = {
    east: f.north * u.up - f.up * u.north,
    north: f.up * u.east - f.east * u.up,
    up: f.east * u.north - f.north * u.east,
  };
  return {
    r,
    u,
    f,
    R: [r.east, u.east, -f.east, r.north, u.north, -f.north, r.up, u.up, -f.up],
    timestamp: date.getTime(),
  };
}

/** device attitude → az/alt/roll. Needs no location (declination 0 = magnetic north). */
export function computeHorizontalPointing(
  attitude: DeviceAttitude,
  declinationDeg: number,
  date: Date,
): HorizontalPointing {
  const { boresight, screenUp } = cameraVectors(attitude, declinationDeg);
  return {
    ...enuToHorizontal(boresight),
    roll: horizontalRoll(boresight, screenUp),
    timestamp: date.getTime(),
  };
}

/** device attitude → RA/Dec/position angle (J2000). */
export function computeEquatorialPointing(
  attitude: DeviceAttitude,
  declinationDeg: number,
  observer: ObserverLocation,
  date: Date,
): EquatorialPointing {
  const { boresight, screenUp } = cameraVectors(attitude, declinationDeg);
  return {
    ...horizontalToEquatorial(boresight, screenUp, observer, date),
    timestamp: date.getTime(),
  };
}

export function computeSkyPointing(
  attitude: DeviceAttitude,
  declinationDeg: number,
  observer: ObserverLocation,
  date: Date,
): SkyPointing {
  return {
    ...computeHorizontalPointing(attitude, declinationDeg, date),
    ...computeEquatorialPointing(attitude, declinationDeg, observer, date),
  };
}
