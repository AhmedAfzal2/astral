import { useCallback, useEffect, useRef } from "react";
import { SENSOR_CONFIG } from "../config";
import {
  computeEquatorialPointing,
  computeHorizontalPointing,
  computeRotationMatrix,
} from "../math/pointing";
import type { EquatorialPointing, HorizontalPointing, RotationMatrix, Vec3 } from "../types";
import { type AttitudeSample, useDeviceAttitude } from "./useDeviceAttitude";
import { useObserverLocation } from "./useObserverLocation";
import { useRefSnapshot } from "./useRefSnapshot";

/**
 * Internal engine shared by the public pointing hooks (not exported from the module).
 * One sensor subscription produces both coordinate systems for every sample.
 */

export type PipelineSample = {
  horizontal: HorizontalPointing;
  /** null until the GPS location is known. */
  equatorial: EquatorialPointing | null;
  rotation: RotationMatrix;
  /** Sensor-clock measurement time in ms (see AttitudeSample.sensorTime). */
  sensorTime: number | null;
  /** Gyroscope rotation, °/s around the device axes (see AttitudeSample.rotationVelocity). */
  rotationVelocity: Vec3 | null;
};

export type PointingHookOptions<T> = {
  /**
   * Called on every sensor sample (~60 Hz) with the latest pointing.
   * Use this to drive animations (e.g. Reanimated shared values), not React state.
   */
  onPointing?: (pointing: T) => void;
  /** How often the returned `pointing` state refreshes. 0 = never (ref only, no re-renders). */
  publishIntervalMs?: number;
  fusion?: boolean;
  /**
   * Set false to pause sensors and GPS (e.g. `useIsFocused()` from the router). Default true.
   * They also pause automatically while the app is in the background.
   */
  enabled?: boolean;
};

function usePointingPipeline({
  fusion,
  enabled,
  onSample,
}: {
  fusion?: boolean;
  enabled?: boolean;
  onSample: (sample: PipelineSample) => void;
}) {
  const location = useObserverLocation(enabled);
  const locationRef = useRef(location);
  const onSampleRef = useRef(onSample);

  useEffect(() => {
    locationRef.current = location;
    onSampleRef.current = onSample;
  }, [location, onSample]);

  const handleAttitude = useCallback((sample: AttitudeSample) => {
    const { observer, declination } = locationRef.current;
    const date = new Date(sample.timestamp);
    // Until declination is known, 0 is used (error = local declination, ~2–3° in Pakistan).
    const correction = declination ?? 0;
    onSampleRef.current({
      horizontal: computeHorizontalPointing(sample.attitude, correction, date),
      rotation: computeRotationMatrix(sample.attitude, correction, date),
      equatorial: observer
        ? computeEquatorialPointing(sample.attitude, correction, observer, date)
        : null,
      sensorTime: sample.sensorTime,
      rotationVelocity: sample.rotationVelocity,
    });
  }, []);

  const attitude = useDeviceAttitude({ onSample: handleAttitude, fusion, enabled });
  return { attitude, location };
}

/**
 * Picks one output (via a stable `select` function) from the pipeline and exposes it
 * both as an always-current ref and as throttled React state.
 */
export function usePointingOutput<T>(
  select: (sample: PipelineSample) => T | null,
  {
    onPointing,
    publishIntervalMs = SENSOR_CONFIG.publishIntervalMs,
    fusion,
    enabled,
  }: PointingHookOptions<T>,
) {
  const latest = useRef<T | null>(null);
  const onPointingRef = useRef(onPointing);

  useEffect(() => {
    onPointingRef.current = onPointing;
  }, [onPointing]);

  const handleSample = useCallback(
    (sample: PipelineSample) => {
      const value = select(sample);
      if (value === null) return;
      latest.current = value;
      onPointingRef.current?.(value);
    },
    [select],
  );

  const { attitude, location } = usePointingPipeline({ fusion, enabled, onSample: handleSample });
  const pointing = useRefSnapshot(latest, null, publishIntervalMs);

  return { latest, pointing, attitude, location };
}
