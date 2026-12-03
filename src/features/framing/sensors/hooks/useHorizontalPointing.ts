import type { HorizontalPointing } from "../types";
import { type PipelineSample, type PointingHookOptions, usePointingOutput } from "./usePointingPipeline";

const selectHorizontal = (sample: PipelineSample) => sample.horizontal;

/**
 * Where the phone's back camera points in the local sky: azimuth, altitude and roll.
 * Works without GPS; once location is known, azimuth is corrected to true north.
 */
export function useHorizontalPointing(options: PointingHookOptions<HorizontalPointing> = {}) {
  const { latest, pointing, attitude, location } = usePointingOutput(selectHorizontal, options);

  return {
    status: attitude.status,
    /** Throttled copy for UI text. */
    pointing,
    /** Always-current value, for reading inside callbacks/animations. */
    latest,
    /** null = true-north correction not known yet (azimuth is magnetic meanwhile). */
    declination: location.declination,
  };
}
