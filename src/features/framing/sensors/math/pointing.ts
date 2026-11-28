import type { ObserverLocation, SkyPointing } from "../types";
import { horizontalToEquatorial } from "./equatorial";
import {
  DEVICE_AXES,
  type DeviceAttitude,
  deviceToEnu,
  enuToHorizontal,
  magneticToTrue,
} from "./orientation";

/**
 * Full pipeline, pure and framework-free:
 * device attitude → camera direction (true north) → az/alt → RA/Dec.
 */
export function computeSkyPointing(
  attitude: DeviceAttitude,
  declinationDeg: number,
  observer: ObserverLocation,
  date: Date,
): SkyPointing {
  const boresight = magneticToTrue(deviceToEnu(attitude, DEVICE_AXES.backCamera), declinationDeg);
  const screenUp = magneticToTrue(deviceToEnu(attitude, DEVICE_AXES.screenUp), declinationDeg);

  return {
    ...enuToHorizontal(boresight),
    ...horizontalToEquatorial(boresight, screenUp, observer, date),
    timestamp: date.getTime(),
  };
}
