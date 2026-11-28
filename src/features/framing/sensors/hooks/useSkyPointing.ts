import type { SensorStatus, SkyPointing } from "../types";
import { type PipelineSample, type PointingHookOptions, usePointingOutput } from "./usePointingPipeline";

const selectSky = ({ horizontal, equatorial }: PipelineSample): SkyPointing | null =>
  equatorial ? { ...horizontal, ...equatorial } : null;

/**
 * Both coordinate systems together (az/alt/roll + RA/Dec/position angle), plus diagnostics.
 * Prefer useHorizontalPointing / useEquatorialPointing when only one is needed.
 */
export function useSkyPointing(options: PointingHookOptions<SkyPointing> = {}) {
  const { latest, pointing, attitude, location } = usePointingOutput(selectSky, options);
  const status: SensorStatus = attitude.status !== "ready" ? attitude.status : location.status;

  return {
    status,
    /** Throttled copy for UI text. */
    pointing,
    /** Always-current value, for reading inside callbacks/animations. */
    latest,
    observer: location.observer,
    /** null = not known yet; 0 is used meanwhile (error = local declination, ~2–3° in Pakistan). */
    declination: location.declination,
    /** Raw attitude stream, mainly for diagnostics. */
    attitude: attitude.latest,
  };
}
