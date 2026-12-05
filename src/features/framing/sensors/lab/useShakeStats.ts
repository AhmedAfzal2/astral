import { type RefObject, useEffect, useState } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { CameraAxes } from "../math/quaternion";
import type { EnuVector, RotationMatrix } from "../types";

/** RMS wobble of the camera direction over the recent window, in degrees. */
export type ShakeStats = { raw: number; smoothed: number };

const MIN_SAMPLES = 20;

function rmsSpread(directions: EnuVector[]): number {
  let e = 0, n = 0, u = 0;
  for (const d of directions) {
    e += d.east;
    n += d.north;
    u += d.up;
  }
  const size = Math.hypot(e, n, u);
  e /= size;
  n /= size;
  u /= size;
  let sum = 0;
  for (const d of directions) {
    const cos = Math.min(1, d.east * e + d.north * n + d.up * u);
    sum += Math.acos(cos) ** 2;
  }
  return (Math.sqrt(sum / directions.length) * 180) / Math.PI;
}

/**
 * Diagnostics only: compares how much the raw and the smoothed camera direction wobble
 * while the phone lies still.
 */
export function useShakeStats(
  raw: RefObject<RotationMatrix | null>,
  smoothed: SharedValue<CameraAxes | null>,
  active: boolean,
  windowMs = 2000,
  intervalMs = 33,
) {
  const [stats, setStats] = useState<ShakeStats | null>(null);

  useEffect(() => {
    if (!active) return;
    const maxSamples = Math.round(windowMs / intervalMs);
    const rawDirections: EnuVector[] = [];
    const smoothedDirections: EnuVector[] = [];
    let ticks = 0;
    const id = setInterval(() => {
      const r = raw.current?.f;
      const s = smoothed.get()?.f;
      if (!r || !s) return;
      rawDirections.push(r);
      smoothedDirections.push(s);
      if (rawDirections.length > maxSamples) {
        rawDirections.shift();
        smoothedDirections.shift();
      }
      ticks++;
      if (ticks % 3 === 0 && rawDirections.length >= MIN_SAMPLES) {
        setStats({ raw: rmsSpread(rawDirections), smoothed: rmsSpread(smoothedDirections) });
      }
    }, intervalMs);
    return () => clearInterval(id);
  }, [active, raw, smoothed, windowMs, intervalMs]);

  return stats;
}
