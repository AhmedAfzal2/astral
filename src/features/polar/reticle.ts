export const CLOCK_HOURS = 12;
const DEGREES_PER_CLOCK_HOUR = 360 / CLOCK_HOURS;

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/**
 * Clockwise angle in degrees from the top of the view to Polaris, measured around the pole.
 * A polar scope is straight-through, so it can only turn the image 180 degrees, never mirror it.
 */
export function polarisViewAngle(hourAngle: number, upsideDown: boolean): number {
  // stars turn counterclockwise around the north pole, 15 degrees per hour
  const angle = -hourAngle * 15 + (upsideDown ? 180 : 0);
  return wrap(angle, 360);
}

/** Clock reading (0 to 12) on the user's reticle where Polaris should sit, given the number at the top of their view. */
export function polarisClockReading(viewAngle: number, numberAtTop: number): number {
  return wrap(viewAngle / DEGREES_PER_CLOCK_HOUR + numberAtTop, CLOCK_HOURS);
}

// Printed key of the Star Adventurer reticle: the marks show Polaris's distance from the pole
// every 4 years from 2012, moving inward. Rings and the bars between them take turns.
const STAR_ADVENTURER_MARKS = [
  "On the outer ring",
  "Between the outer and middle rings",
  "On the middle ring",
  "Between the middle and inner rings",
  "On the inner ring",
  "Just inside the inner ring",
];
const FIRST_MARK_YEAR = 2012;
const YEARS_PER_MARK = 4;

/** How many marks in from the outer ring Polaris sits that year, e.g. 2.5. */
export function starAdventurerMark(year: number): number {
  return (year - FIRST_MARK_YEAR) / YEARS_PER_MARK;
}

/** The nearest printed mark in words, with the year printed on the reticle. */
export function starAdventurerRing(year: number): string {
  const last = STAR_ADVENTURER_MARKS.length - 1;
  const mark = Math.min(last, Math.max(0, Math.round(starAdventurerMark(year))));
  return `${STAR_ADVENTURER_MARKS[mark]} (${FIRST_MARK_YEAR + mark * YEARS_PER_MARK} mark)`;
}

// Rings of the iOptron dial for Polaris, in arcminutes from the pole
const IOPTRON_RINGS = [36, 40, 44];

/** Where Polaris sits between the rings printed on the iOptron dial, e.g. "37.2' from the centre, between the 36' and 40' rings". */
export function ioptronRing(distance: number): string {
  const outside = IOPTRON_RINGS.findIndex((ring) => distance <= ring);
  const where =
    outside === 0
      ? `inside the ${IOPTRON_RINGS[0]}' ring`
      : outside === -1
        ? `outside the ${IOPTRON_RINGS[IOPTRON_RINGS.length - 1]}' ring`
        : `between the ${IOPTRON_RINGS[outside - 1]}' and ${IOPTRON_RINGS[outside]}' rings`;
  return `${distance.toFixed(1)}' from the centre, ${where}`;
}
