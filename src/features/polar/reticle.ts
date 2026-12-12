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

// Printed key of the Star Adventurer reticle: six marks, from the outer ring inward, for where
// Polaris sits in each year. Rings and the bars between them take turns. The distances are
// Polaris's mean distance from the pole in arcminutes at the start of that year (IAU 2006 precession).
const STAR_ADVENTURER_MARKS = [
  { year: 2012, distance: 41.07, place: "On the outer ring" },
  { year: 2016, distance: 40.09, place: "Between the outer and middle rings" },
  { year: 2020, distance: 39.12, place: "On the middle ring" },
  { year: 2024, distance: 38.18, place: "Between the middle and inner rings" },
  { year: 2028, distance: 37.26, place: "On the inner ring" },
  { year: 2032, distance: 36.37, place: "Just inside the inner ring" },
];

/** How many marks in from the outer ring a distance from the pole falls, e.g. 2.5 is halfway from the third to the fourth. */
export function starAdventurerMark(distance: number): number {
  const next = STAR_ADVENTURER_MARKS.findIndex((mark) => distance > mark.distance);
  const last = STAR_ADVENTURER_MARKS.length - 1;
  // past either end, carry on with the spacing of the nearest two marks
  const to = next === -1 ? last : Math.max(1, next);
  const { distance: outer } = STAR_ADVENTURER_MARKS[to - 1];
  const { distance: inner } = STAR_ADVENTURER_MARKS[to];
  return to - 1 + (outer - distance) / (outer - inner);
}

/** The nearest printed mark in words, with the year printed on the reticle. */
export function starAdventurerRing(distance: number): string {
  const last = STAR_ADVENTURER_MARKS.length - 1;
  const { place, year } = STAR_ADVENTURER_MARKS[Math.min(last, Math.max(0, Math.round(starAdventurerMark(distance))))];
  return `${place} (${year} mark)`;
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
