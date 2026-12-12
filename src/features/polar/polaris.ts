import { Body, DefineStar, HourAngle, Observer } from "astronomy-engine";

// Hipparcos J2000 position of Polaris (HIP 11767)
const POLARIS_RA_HOURS = 2 + 31 / 60 + 49.09 / 3600;
const POLARIS_DEC_DEG = 89 + 15 / 60 + 50.79 / 3600;
const POLARIS_DISTANCE_LY = 433;

/** Hour angle of Polaris in hours (0 to 24) for this time and place. */
export function polarisHourAngle(date: Date, observer: Observer): number {
  DefineStar(Body.Star1, POLARIS_RA_HOURS, POLARIS_DEC_DEG, POLARIS_DISTANCE_LY);
  return HourAngle(Body.Star1, date, observer);
}
