import {
  EquatorFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_HOR_EQJ,
  SiderealTime,
  Vector,
  type AstroTime,
} from "astronomy-engine";
import type { EnuVector, EquatorialCoordinates, ObserverLocation } from "../types";
import { DEG, RAD, wrap360 } from "./angles";

/** Astronomy Engine's horizontal frame is x = north, y = west, z = zenith. */
function enuToAstronomyHorizontal(v: EnuVector, time: AstroTime): Vector {
  return new Vector(v.north, -v.east, v.up, time);
}

/**
 * Converts where the camera points (and which way is "up" on the screen)
 * from the local sky to J2000 RA/Dec.
 *
 * Both inputs must already be referenced to TRUE north. Atmospheric refraction is ignored;
 * it is well under the sensors' accuracy except very close to the horizon.
 *
 * @param boresight Direction the camera looks.
 * @param screenUp Direction of the top edge of the screen.
 */
export function horizontalToEquatorial(
  boresight: EnuVector,
  screenUp: EnuVector,
  observer: ObserverLocation,
  date: Date,
): EquatorialCoordinates {
  const time = MakeTime(date);
  const rotation = Rotation_HOR_EQJ(
    time,
    new Observer(observer.latitude, observer.longitude, observer.height),
  );

  const center = RotateVector(rotation, enuToAstronomyHorizontal(boresight, time));
  const up = RotateVector(rotation, enuToAstronomyHorizontal(screenUp, time));
  const { ra, dec } = EquatorFromVector(center);

  // Local "north" and "east" directions on the sky at (ra, dec), in the EQJ frame.
  const raRad = ra * 15 * DEG;
  const decRad = dec * DEG;
  const northX = -Math.sin(decRad) * Math.cos(raRad);
  const northY = -Math.sin(decRad) * Math.sin(raRad);
  const northZ = Math.cos(decRad);
  const eastX = -Math.sin(raRad);
  const eastY = Math.cos(raRad);

  const upNorth = up.x * northX + up.y * northY + up.z * northZ;
  const upEast = up.x * eastX + up.y * eastY;

  return {
    ra,
    dec,
    positionAngle: wrap360(Math.atan2(upEast, upNorth) * RAD),
  };
}

/**
 * Local sidereal time in hours. When the camera points straight up,
 * RA should equal this and Dec should equal the observer's latitude (a daylight self-test).
 */
export function localSiderealTime(longitude: number, date: Date): number {
  const gst = SiderealTime(date);
  return (((gst + longitude / 15) % 24) + 24) % 24;
}
