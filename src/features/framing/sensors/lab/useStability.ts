import { useCallback, useRef } from "react";
import { wrap180 } from "../math/angles";
import type { SkyPointing } from "../types";

/** Standard deviation (σ) in degrees over the recent window. */
export type StabilityStats = {
  azimuth: number;
  altitude: number;
  dec: number;
  samples: number;
};

const MIN_SAMPLES = 10;

function standardDeviation(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
}

/**
 * Diagnostics only: measures how much the pointing wobbles while the phone is held still.
 * Feed it every sample via `record` (e.g. as useSkyPointing's onPointing).
 */
export function useStability(windowMs = 2000) {
  const buffer = useRef<SkyPointing[]>([]);
  const stats = useRef<StabilityStats | null>(null);

  const record = useCallback(
    (pointing: SkyPointing) => {
      const samples = buffer.current;
      samples.push(pointing);
      while (samples.length > 0 && pointing.timestamp - samples[0].timestamp > windowMs) {
        samples.shift();
      }
      if (samples.length < MIN_SAMPLES) {
        stats.current = null;
        return;
      }
      // Azimuth wraps at 360°, so measure it relative to the first sample.
      const reference = samples[0].azimuth;
      stats.current = {
        azimuth: standardDeviation(samples.map((s) => wrap180(s.azimuth - reference))),
        altitude: standardDeviation(samples.map((s) => s.altitude)),
        dec: standardDeviation(samples.map((s) => s.dec)),
        samples: samples.length,
      };
    },
    [windowMs],
  );

  const reset = useCallback(() => {
    buffer.current = [];
    stats.current = null;
  }, []);

  return { record, reset, stats };
}
