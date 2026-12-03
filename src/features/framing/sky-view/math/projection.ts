/**
 * RA/Dec → position on an equirectangular whole-sky image.
 * Layout: RA increases to the LEFT (RA 0h at the right edge), +90° Dec at the top.
 *
 * Functions are worklets so they can run inside Reanimated animated styles (UI thread).
 */

export type ImagePoint = { x: number; y: number };

export function skyToImagePoint(ra: number, dec: number, width: number, height: number): ImagePoint {
  "worklet";
  return {
    x: (1 - ra / 24) * width,
    y: ((90 - dec) / 180) * height,
  };
}

export function clamp(value: number, min: number, max: number): number {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

/** Wraps `value` into [0, period). */
export function wrap(value: number, period: number): number {
  "worklet";
  return ((value % period) + period) % period;
}

const DEG = Math.PI / 180;

/** A J2000 unit vector: x toward RA 0h, z toward the north celestial pole. */
export type SkyVector = { x: number; y: number; z: number };

/** The observer's horizon axes in J2000 (same shape as the sensors module's HorizonFrame). */
export type HorizonAxes = { zenith: SkyVector; north: SkyVector; east: SkyVector };

export type RaDec = { ra: number; dec: number };

/** Highest |altitude| (or |Dec| in the north-up chart) a drag can reach; exactly ±90° has no azimuth. */
const MAX_DRAG_ALTITUDE = 89.9;

export function raDecToVector(ra: number, dec: number): SkyVector {
  "worklet";
  const a = ra * 15 * DEG;
  const d = dec * DEG;
  return { x: Math.cos(d) * Math.cos(a), y: Math.cos(d) * Math.sin(a), z: Math.sin(d) };
}

export function vectorToRaDec(v: SkyVector): RaDec {
  "worklet";
  const length = Math.hypot(v.x, v.y, v.z);
  return {
    ra: wrap(Math.atan2(v.y, v.x) / DEG / 15, 24),
    dec: Math.asin(clamp(v.z / length, -1, 1)) / DEG,
  };
}

/** Altitude and azimuth (degrees, azimuth from north through east) of (ra, dec). */
export function raDecToAltAz(ra: number, dec: number, axes: HorizonAxes): { alt: number; az: number } {
  "worklet";
  const c = raDecToVector(ra, dec);
  const up = c.x * axes.zenith.x + c.y * axes.zenith.y + c.z * axes.zenith.z;
  const north = c.x * axes.north.x + c.y * axes.north.y + c.z * axes.north.z;
  const east = c.x * axes.east.x + c.y * axes.east.y + c.z * axes.east.z;
  return { alt: Math.asin(clamp(up, -1, 1)) / DEG, az: wrap(Math.atan2(east, north) / DEG, 360) };
}

export function altAzToRaDec(alt: number, az: number, axes: HorizonAxes): RaDec {
  "worklet";
  const h = Math.cos(alt * DEG);
  const n = h * Math.cos(az * DEG);
  const e = h * Math.sin(az * DEG);
  const u = Math.sin(alt * DEG);
  return vectorToRaDec({
    x: n * axes.north.x + e * axes.east.x + u * axes.zenith.x,
    y: n * axes.north.y + e * axes.east.y + u * axes.zenith.y,
    z: n * axes.north.z + e * axes.east.z + u * axes.zenith.z,
  });
}

/**
 * One drag step: where the view center moves when the finger moves by (dx, dy) screen pixels,
 * so that the sky under the finger follows it.
 * - With the horizon known (level view): horizontal drags turn along the horizon (azimuth),
 *   vertical drags change altitude, stopping just short of straight up/down. Like Stellarium,
 *   and fully reversible.
 * - Without it (north-up chart): horizontal drags follow lines of constant Dec, vertical drags
 *   change Dec, in the directions shown on screen (rotated by `pa`). Also fully reversible.
 */
export function panStep(
  ra: number,
  dec: number,
  dx: number,
  dy: number,
  pixelsPerDegree: number,
  pa: number,
  axes: HorizonAxes | null,
): RaDec {
  "worklet";
  if (axes) {
    const { alt, az } = raDecToAltAz(ra, dec, axes);
    const newAlt = clamp(alt + dy / pixelsPerDegree, -MAX_DRAG_ALTITUDE, MAX_DRAG_ALTITUDE);
    // Turning by dAz moves the view by dAz·cos(alt) degrees; divide to keep it under the finger.
    const newAz = az - dx / pixelsPerDegree / Math.max(Math.cos(alt * DEG), 1e-3);
    return altAzToRaDec(newAlt, newAz, axes);
  }
  // Undo the on-screen rotation: express the drag in sky directions (north up, east left).
  const p = pa * DEG;
  const east = (dx * Math.cos(p) + dy * Math.sin(p)) / pixelsPerDegree;
  const north = (-dx * Math.sin(p) + dy * Math.cos(p)) / pixelsPerDegree;
  return {
    ra: wrap(ra + east / 15 / Math.max(Math.cos(dec * DEG), 1e-3), 24),
    dec: clamp(dec + north, -MAX_DRAG_ALTITUDE, MAX_DRAG_ALTITUDE),
  };
}

/**
 * Position angle (degrees, north through east) that puts the zenith at the top of the screen,
 * i.e. keeps the horizon level when looking at (ra, dec) (the parallactic angle).
 * Computed from the zenith's J2000 direction rather than latitude and sidereal time, so it is
 * exact with J2000 RA/Dec (mixing J2000 with sidereal time is off by up to ~4° near the zenith).
 *
 * @returns null where "level" is undefined: looking straight up or straight down.
 */
export function levelPositionAngle(ra: number, dec: number, zenith: SkyVector): number | null {
  "worklet";
  const a = ra * 15 * DEG;
  const d = dec * DEG;
  const towardEast = -zenith.x * Math.sin(a) + zenith.y * Math.cos(a);
  const towardNorth =
    -zenith.x * Math.sin(d) * Math.cos(a) - zenith.y * Math.sin(d) * Math.sin(a) + zenith.z * Math.cos(d);
  if (Math.hypot(towardEast, towardNorth) < 1e-9) return null;
  return wrap(Math.atan2(towardEast, towardNorth) / DEG, 360);
}

/** Moves from angle `from` toward `to` (degrees) by fraction `t`, the short way round. */
export function blendAngle(from: number, to: number, t: number): number {
  "worklet";
  const difference = wrap(to - from + 180, 360) - 180;
  return wrap(from + difference * t, 360);
}
