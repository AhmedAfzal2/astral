import { EquatorFromVector, MakeTime, RotateVector, Rotation_EQJ_EQD, SiderealTime, Vector } from "astronomy-engine";

/**
 * Small, fast sky formulas used for many targets at once. The exact pieces (sidereal time,
 * precession, Sun/Moon/planets) come from astronomy-engine; the per-target altitude uses the
 * standard spherical formula, so ~400 targets × ~80 time steps take only milliseconds.
 * Checked against astronomy-engine's full routine (see the step-3 guide for the numbers).
 */

export const RAD = Math.PI / 180;

/** Right ascension and declination, both in degrees. */
export type RaDec = { ra: number; dec: number };

export type AltAz = { alt: number; az: number };

/** J2000 catalogue position -> true position for this date (precession + nutation). */
export function precessToDate(j2000: RaDec, date: Date): RaDec {
  const time = MakeTime(date);
  const c = Math.cos(j2000.dec * RAD);
  const v = new Vector(
    c * Math.cos(j2000.ra * RAD),
    c * Math.sin(j2000.ra * RAD),
    Math.sin(j2000.dec * RAD),
    time,
  );
  const eq = EquatorFromVector(RotateVector(Rotation_EQJ_EQD(time), v));
  return { ra: eq.ra * 15, dec: eq.dec };
}

/** Local apparent sidereal time in degrees (0..360). */
export function localSiderealDeg(date: Date, longitude: number): number {
  return (((SiderealTime(date) * 15 + longitude) % 360) + 360) % 360;
}

/**
 * Altitude/azimuth (degrees; azimuth from north through east) of a position of date,
 * given the local sidereal time and latitude. No refraction (it only matters near the horizon).
 */
export function altAz(pos: RaDec, lstDeg: number, latitude: number): AltAz {
  const h = (lstDeg - pos.ra) * RAD;
  const d = pos.dec * RAD;
  const p = latitude * RAD;
  const sinAlt = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(p) - Math.tan(d) * Math.cos(p)) / RAD + 180;
  return { alt: alt / RAD, az: az % 360 };
}

/** Angle between two sky positions, degrees. */
export function separation(a: RaDec, b: RaDec): number {
  const cos =
    Math.sin(a.dec * RAD) * Math.sin(b.dec * RAD) +
    Math.cos(a.dec * RAD) * Math.cos(b.dec * RAD) * Math.cos((a.ra - b.ra) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
}
