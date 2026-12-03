import type { RotationMatrix } from "../types";
import { type PipelineSample, type PointingHookOptions, usePointingOutput } from "./usePointingPipeline";

const selectRotation = (sample: PipelineSample) => sample.rotation;

/**
 * The phone's rotation matrix (true-north East-North-Up), updated ~60 Hz.
 *
 * `matrix.current` always holds the latest value: read it when drawing (e.g. each frame).
 * By default this hook never re-renders the component. Pass `publishIntervalMs` to also get
 * a throttled `snapshot` in React state (e.g. for showing numbers).
 * Works without GPS; once location is known, it is corrected to true north.
 */
export function useRotationMatrix({
  publishIntervalMs = 0,
  ...options
}: PointingHookOptions<RotationMatrix> = {}) {
  const { latest, pointing, attitude, location } = usePointingOutput(selectRotation, {
    publishIntervalMs,
    ...options,
  });

  return {
    status: attitude.status,
    /** Always-current matrix (null until the first sensor sample). */
    matrix: latest,
    /** Throttled copy, only updated when `publishIntervalMs` > 0. */
    snapshot: pointing,
    /** null until the GPS location is known. */
    observer: location.observer,
    /** null = true-north correction not known yet (magnetic north is used meanwhile). */
    declination: location.declination,
  };
}
