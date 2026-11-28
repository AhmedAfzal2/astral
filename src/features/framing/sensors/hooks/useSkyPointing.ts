import { useCallback, useEffect, useRef } from "react";
import { SENSOR_CONFIG } from "../config";
import { computeSkyPointing } from "../math/pointing";
import type { SensorStatus, SkyPointing } from "../types";
import { type AttitudeSample, useDeviceAttitude } from "./useDeviceAttitude";
import { useObserverLocation } from "./useObserverLocation";
import { useRefSnapshot } from "./useRefSnapshot";

type Options = {
  /**
   * Called on every sensor sample (~60 Hz) with the latest pointing.
   * Use this to drive animations (e.g. Reanimated shared values), not React state.
   */
  onPointing?: (pointing: SkyPointing) => void;
  /** How often the returned `pointing` state refreshes. */
  publishIntervalMs?: number;
};

/**
 * Public entry point of the sensors module: where the phone's back camera points,
 * as J2000 RA/Dec (plus az/alt and the screen's position angle).
 */
export function useSkyPointing({
  onPointing,
  publishIntervalMs = SENSOR_CONFIG.publishIntervalMs,
}: Options = {}) {
  const location = useObserverLocation();
  const latest = useRef<SkyPointing | null>(null);
  const locationRef = useRef(location);
  const onPointingRef = useRef(onPointing);

  useEffect(() => {
    locationRef.current = location;
    onPointingRef.current = onPointing;
  }, [location, onPointing]);

  const handleSample = useCallback((sample: AttitudeSample) => {
    const { observer, declination } = locationRef.current;
    if (!observer) return;
    const pointing = computeSkyPointing(
      sample.attitude,
      declination ?? 0,
      observer,
      new Date(sample.timestamp),
    );
    latest.current = pointing;
    onPointingRef.current?.(pointing);
  }, []);

  const attitude = useDeviceAttitude({ onSample: handleSample });
  const pointing = useRefSnapshot(latest, null, publishIntervalMs);

  const status: SensorStatus =
    attitude.status !== "ready" ? attitude.status : location.status;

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
