const CLOCK_HOURS = 12;
const DEGREES_PER_CLOCK_HOUR = 360 / CLOCK_HOURS;

export interface ScopeView {
  flipHorizontal: boolean;
  flipVertical: boolean;
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** Clockwise angle in degrees from the top of the view to Polaris, measured around the pole. */
export function polarisViewAngle(hourAngle: number, view: ScopeView): number {
  // stars turn counterclockwise around the north pole, 15 degrees per hour
  let angle = -hourAngle * 15;
  if (view.flipHorizontal) angle = -angle;
  if (view.flipVertical) angle = 180 - angle;
  return wrap(angle, 360);
}

/** Clock reading (0 to 12) on the user's reticle where Polaris should sit, given the number at the top of their view. */
export function polarisClockReading(viewAngle: number, numberAtTop: number): number {
  return wrap(viewAngle / DEGREES_PER_CLOCK_HOUR + numberAtTop, CLOCK_HOURS);
}
