/**
 * RA/Dec → position on an equirectangular whole-sky image.
 * Layout: RA increases to the LEFT (RA 0h at the right edge), +90° Dec at the top.
 *
 * Functions are worklets so they can run inside Reanimated animated styles (UI thread).
 */

export type ImagePoint = { x: number; y: number };

/** Position of (ra, dec) on an image of size width × height. */
export function skyToImagePoint(ra: number, dec: number, width: number, height: number): ImagePoint {
  "worklet";
  return {
    x: (1 - ra / 24) * width,
    y: ((90 - dec) / 180) * height,
  };
}

/** Wraps `value` into [0, period). */
export function wrap(value: number, period: number): number {
  "worklet";
  return ((value % period) + period) % period;
}
