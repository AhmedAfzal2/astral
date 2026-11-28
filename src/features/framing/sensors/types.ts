export type Vec3 = { x: number; y: number; z: number };
export type EnuVector = { east: number; north: number; up: number };

export type ObserverLocation = {
  latitude: number;
  longitude: number;
  height: number;
};

export type HorizontalCoordinates = {
  /** 0 = true north, 90 = east, clockwise. Range [0, 360). */
  azimuth: number;
  /** Angle above the horizon. Range [-90, 90]. */
  altitude: number;
};

/** Celestial direction, J2000 equator and equinox (same frame as Gaia / most catalogs). */
export type EquatorialCoordinates = {
  /** Right ascension in hours. Range [0, 24). */
  ra: number;
  /** Declination in degrees. Range [-90, 90]. */
  dec: number;
  /**
   * Which way the top of the screen points on the sky, in degrees,
   * measured from celestial north toward east. Range [0, 360).
   * The star map uses this to rotate its view.
   */
  positionAngle: number;
};

/** Where the back camera points in the local sky (no GPS required). */
export type HorizontalPointing = HorizontalCoordinates & {
  /**
   * Rotation of the screen's top edge, in degrees, measured from "toward the zenith"
   * toward increasing azimuth. 0 = phone held straight, 90 = rotated clockwise. Range [0, 360).
   * An az/alt star map uses this to rotate its view.
   */
  roll: number;
  /** Unix time in milliseconds when this sample was computed. */
  timestamp: number;
};

/** Where the back camera points on the celestial sphere (needs GPS + time). */
export type EquatorialPointing = EquatorialCoordinates & {
  /** Unix time in milliseconds when this sample was computed. */
  timestamp: number;
};

/** Both coordinate systems together. */
export type SkyPointing = HorizontalPointing & EquatorialPointing;

export type SensorStatus =
  | "initializing"
  /** Required hardware is missing. */
  | "unavailable"
  /** Hardware exists but no data arrived in time (blocked by OS/browser, or sensor silent). */
  | "no-data"
  | "permission-denied"
  | "ready";
