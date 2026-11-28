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
