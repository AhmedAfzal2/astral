import { DeviceMotion, Magnetometer } from "expo-sensors";
import { useEffect, useRef, useState } from "react";
import { SENSOR_CONFIG } from "../config";
import { attitudeFromGravityAndField, type DeviceAttitude } from "../math/orientation";
import { lowPass, sub, vec3 } from "../math/vector";
import type { SensorStatus, Vec3 } from "../types";

export type AttitudeSample = {
  attitude: DeviceAttitude;
  /** Smoothed gravity in device frame, pointing to the ground, m/s². */
  gravity: Vec3;
  /** Smoothed magnetic field in device frame, µT. */
  magneticField: Vec3;
  /** Unix time in ms. */
  timestamp: number;
};

type Options = {
  /** Called for every sensor sample (~60 Hz). Keep it cheap; don't set React state here. */
  onSample?: (sample: AttitudeSample) => void;
  sampleIntervalMs?: number;
};

/**
 * Subscribes to DeviceMotion (OS-fused gravity) and the magnetometer and
 * produces the phone's attitude on every sample.
 *
 * Results are delivered through `onSample` and `latest` (a ref) rather than React state,
 * so 60 Hz updates never cause 60 Hz re-renders.
 */
export function useDeviceAttitude({
  onSample,
  sampleIntervalMs = SENSOR_CONFIG.sampleIntervalMs,
}: Options = {}) {
  const [status, setStatus] = useState<SensorStatus>("initializing");
  const latest = useRef<AttitudeSample | null>(null);
  const onSampleRef = useRef(onSample);

  useEffect(() => {
    onSampleRef.current = onSample;
  }, [onSample]);

  useEffect(() => {
    let cancelled = false;
    let gravity: Vec3 | null = null;
    let field: Vec3 | null = null;
    let receivedData = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const subscriptions: { remove: () => void }[] = [];

    // Status is decided by whether data actually arrives, not by permission APIs.
    // DeviceMotion.requestPermissionsAsync() asks for step-counting access
    // (Android ACTIVITY_RECOGNITION, iOS CMPedometer), which orientation sensors don't need.
    // Where a platform really blocks the data (e.g. a browser), the watchdog reports "no-data".
    (async () => {
      let available = false;
      try {
        const [motionOk, magOk] = await Promise.all([
          DeviceMotion.isAvailableAsync(),
          Magnetometer.isAvailableAsync(),
        ]);
        available = motionOk && magOk;
      } catch {
        available = false;
      }
      if (cancelled) return;
      if (!available) {
        setStatus("unavailable");
        return;
      }

      DeviceMotion.setUpdateInterval(sampleIntervalMs);
      Magnetometer.setUpdateInterval(sampleIntervalMs);

      subscriptions.push(
        Magnetometer.addListener(({ x, y, z }) => {
          field = lowPass(field, vec3(x, y, z), SENSOR_CONFIG.magneticSmoothing);
        }),
        DeviceMotion.addListener(({ accelerationIncludingGravity: total, acceleration: user }) => {
          if (!total) return;
          // Remove the user's hand motion to keep only gravity (works on iOS and Android).
          const totalVec = vec3(total.x, total.y, total.z);
          const down = user ? sub(totalVec, vec3(user.x, user.y, user.z)) : totalVec;
          gravity = lowPass(gravity, down, SENSOR_CONFIG.gravitySmoothing);
          if (!field) return;

          const attitude = attitudeFromGravityAndField(gravity, field);
          if (!attitude) return;

          const sample: AttitudeSample = {
            attitude,
            gravity,
            magneticField: field,
            timestamp: Date.now(),
          };
          latest.current = sample;
          if (!receivedData) {
            receivedData = true;
            setStatus("ready");
          }
          onSampleRef.current?.(sample);
        }),
      );

      watchdog = setTimeout(() => {
        if (!receivedData) setStatus("no-data");
      }, SENSOR_CONFIG.noDataTimeoutMs);
    })();

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      subscriptions.forEach((s) => s.remove());
    };
  }, [sampleIntervalMs]);

  return { status, latest };
}
