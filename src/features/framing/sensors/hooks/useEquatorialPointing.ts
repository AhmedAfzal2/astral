import type { EquatorialPointing, SensorStatus } from "../types";
import { type PipelineSample, type PointingHookOptions, usePointingOutput } from "./usePointingPipeline";

const selectEquatorial = (sample: PipelineSample) => sample.equatorial;

/**
 * Where the phone's back camera points on the celestial sphere: J2000 RA/Dec and
 * position angle. Needs GPS + time; `pointing` stays null until location is known.
 */
export function useEquatorialPointing(options: PointingHookOptions<EquatorialPointing> = {}) {
  const { latest, pointing, attitude, location } = usePointingOutput(selectEquatorial, options);
  const status: SensorStatus = attitude.status !== "ready" ? attitude.status : location.status;

  return {
    status,
    /** Throttled copy for UI text. */
    pointing,
    /** Always-current value, for reading inside callbacks/animations. */
    latest,
    observer: location.observer,
  };
}
