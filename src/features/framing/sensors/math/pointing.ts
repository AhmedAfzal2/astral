import type {
  EnuVector,
  EquatorialPointing,
  HorizontalPointing,
  ObserverLocation,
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

/** Both coordinate systems at once. */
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
