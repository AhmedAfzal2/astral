import { Body, DefineStar, Equator, HourAngle, MakeTime, Observer } from "astronomy-engine";

// Polaris (HIP 11767) from the Hipparcos catalogue: J2000 position and yearly proper motion
const RA_HOURS = 2 + 31 / 60 + 49.09456 / 3600;
const DEC_DEG = 89 + 15 / 60 + 50.7923 / 3600;
const RA_MOTION_ARCSEC = 0.04448; // already multiplied by cos(dec), as catalogues list it
const DEC_MOTION_ARCSEC = -0.01185;
const DISTANCE_LY = 433;

/** The date as a decimal year, e.g. 2026.95. */
export function decimalYear(date: Date): number {
  return 2000 + MakeTime(date).tt / 365.25;
}

/**
 * Tells astronomy-engine where Polaris is on this date. Proper motion is applied here because
 * its stars don't move on their own; it handles precession, nutation, aberration and sidereal time.
 */
function definePolaris(date: Date) {
  const years = decimalYear(date) - 2000;
  const raMotionDeg = RA_MOTION_ARCSEC / 3600 / Math.cos((DEC_DEG * Math.PI) / 180);
  DefineStar(
    Body.Star1,
    RA_HOURS + (years * raMotionDeg) / 15,
    DEC_DEG + (years * DEC_MOTION_ARCSEC) / 3600,
    DISTANCE_LY,
  );
}

/** Hour angle of Polaris in hours (0 to 24) for this time and place. */
export function polarisHourAngle(date: Date, observer: Observer): number {
  definePolaris(date);
  return HourAngle(Body.Star1, date, observer);
}

/** Distance of Polaris from the north celestial pole in arcminutes. */
export function polarisDistance(date: Date, observer: Observer): number {
  definePolaris(date);
  return (90 - Equator(Body.Star1, date, observer, true, true).dec) * 60;
}
