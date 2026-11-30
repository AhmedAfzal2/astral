import {
  Atmosphere,
  EquatorFromVector,
  MakeTime,
  Observer,
  Refraction,
  RotateVector,
  Rotation_HOR_EQJ,
  SiderealTime,
  Vector,
  type AstroTime,
} from "astronomy-engine";
import { SENSOR_CONFIG } from "../config";
import type { EnuVector, EquatorialCoordinates, ObserverLocation, Vec3 } from "../types";
import { DEG, RAD, wrap360 } from "./angles";

/** Small step used to carry the screen-up direction through the refraction correction. */
const UP_PROBE = 1e-3;

/** Convergence limits for undoing refraction (degrees, iterations). */
const REFRACTION_TOLERANCE = 1e-9;
const REFRACTION_MAX_ITERATIONS = 20;

/**
 * True altitude whose refracted (apparent) altitude equals `apparent`, in degrees.
 * Solves `true + density × Refraction(true) = apparent` by fixed-point iteration.
 *
 * Astronomy Engine's own InverseRefraction is not used: it loops until the error is below
 * 1e-14 with no iteration limit, which floating point cannot always reach for |altitude| > 64°,
 * so it can hang forever (e.g. a phone lying face-up).
 */
function unrefractedAltitude(apparent: number, density: number): number {
  if (!Number.isFinite(apparent)) return apparent; // Refraction() throws on non-numbers
  let altitude = apparent - density * Refraction("normal", apparent);
  for (let i = 0; i < REFRACTION_MAX_ITERATIONS; i++) {
    const diff = altitude + density * Refraction("normal", altitude) - apparent;
    if (Math.abs(diff) < REFRACTION_TOLERANCE) break;
    altitude -= diff;
  }
  return altitude;
}

/** Astronomy Engine's horizontal frame is x = north, y = west, z = zenith. */
function enuToAstronomyHorizontal(v: EnuVector, time: AstroTime): Vector {
  return new Vector(v.north, -v.east, v.up, time);
}

/**
 * Removes atmospheric refraction from an apparent (seen) direction: objects appear higher
 * than they really are (~0.5° at the horizon, ~0.03° at 30°). Azimuth is unchanged.
 *
 * @param density Air density relative to sea level (thinner air at altitude bends less).
 */
function removeRefraction(v: EnuVector, density: number): EnuVector {
  const horizontal = Math.hypot(v.east, v.north);
  if (horizontal < 1e-12) return v; // straight up/down: no refraction, azimuth undefined
  const apparentAltitude = Math.atan2(v.up, horizontal) * RAD;
  const trueAltitude = unrefractedAltitude(apparentAltitude, density);
  const cosAlt = Math.cos(trueAltitude * DEG);
  return {
    east: (v.east / horizontal) * cosAlt,
    north: (v.north / horizontal) * cosAlt,
    up: Math.sin(trueAltitude * DEG),
  };
}

/**
 * Converts where the camera points (and which way is "up" on the screen)
 * from the local sky to J2000 RA/Dec.
 *
 * Both inputs must already be referenced to TRUE north. They describe where things
 * APPEAR; atmospheric refraction is removed first (unless disabled), using a standard
 * atmosphere scaled to the observer's elevation.
 *
 * @param boresight Direction the camera looks.
 * @param screenUp Direction of the top edge of the screen.
 */
export function horizontalToEquatorial(
  boresight: EnuVector,
  screenUp: EnuVector,
  observer: ObserverLocation,
  date: Date,
  { refraction = SENSOR_CONFIG.refraction }: { refraction?: boolean } = {},
): EquatorialCoordinates {
  if (refraction) {
    const density = Atmosphere(Math.max(0, observer.height)).density;
    const trueCenter = removeRefraction(boresight, density);
    // Carry screen-up through the same correction: the direction from the corrected center
    // to a corrected point slightly "up" the screen.
    const probe = removeRefraction(
      {
        east: boresight.east + UP_PROBE * screenUp.east,
        north: boresight.north + UP_PROBE * screenUp.north,
        up: boresight.up + UP_PROBE * screenUp.up,
      },
      density,
    );
    boresight = trueCenter;
    screenUp = {
      east: probe.east - trueCenter.east,
      north: probe.north - trueCenter.north,
      up: probe.up - trueCenter.up,
    };
  }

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

/** The observer's horizon axes as J2000 unit vectors (x toward RA 0h, z toward the north pole). */
export type HorizonFrame = {
  /** Straight up. */
  zenith: Vec3;
  /** The north point on the horizon (true north). */
  north: Vec3;
  /** The east point on the horizon. */
  east: Vec3;
};

/**
 * The horizon axes in J2000, from the same transform as RA/Dec, so azimuth/altitude derived
 * from it match the pointing output exactly. The sky turns about 0.004° per second.
 */
export function horizonFrame(observer: ObserverLocation, date: Date): HorizonFrame {
  const time = MakeTime(date);
  const rotation = Rotation_HOR_EQJ(
    time,
    new Observer(observer.latitude, observer.longitude, observer.height),
  );
  const axis = (x: number, y: number, z: number): Vec3 => {
    const v = RotateVector(rotation, new Vector(x, y, z, time));
    return { x: v.x, y: v.y, z: v.z };
  };
  // Astronomy Engine's horizontal frame is x = north, y = west, z = zenith.
  return { zenith: axis(0, 0, 1), north: axis(1, 0, 0), east: axis(0, -1, 0) };
}

/**
 * Local sidereal time in hours. When the camera points straight up,
 * RA should equal this and Dec should equal the observer's latitude (a daylight self-test).
 */
export function localSiderealTime(longitude: number, date: Date): number {
  const gst = SiderealTime(date);
  return (((gst + longitude / 15) % 24) + 24) % 24;
}
