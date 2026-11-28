import { DeviceMotion, Gyroscope, Magnetometer } from "expo-sensors";
import { useEffect, useRef, useState } from "react";
import { SENSOR_CONFIG } from "../config";
import { type FusionState, fuseStep, initFusion, isStill } from "../math/fusion";
import { attitudeFromGravityAndField, type DeviceAttitude } from "../math/orientation";
import { length, lowPass, normalize, scale, sub, vec3 } from "../math/vector";
import type { SensorStatus, Vec3 } from "../types";
import { useAppActive } from "./useAppActive";

export type AttitudeSample = {
  attitude: DeviceAttitude;
  /** Smoothed gravity in device frame, pointing to the ground, m/s². */
  gravity: Vec3;
  /** Smoothed magnetic field in device frame, µT. */
  magneticField: Vec3;
  /** True when the gyroscope fusion produced this sample. */
  fused: boolean;
  /** False when the magnetic field looks disturbed (metal nearby) and heading correction is paused. */
  magnetometerTrusted: boolean;
  /** Whether the fusion filter treats the phone as still (fast settling). null when fusion is off. */
  still: boolean | null;
  /** Unix time in ms. */
  timestamp: number;
};

type Options = {
  /** Called for every sensor sample (~60 Hz). Keep it cheap; don't set React state here. */
  onSample?: (sample: AttitudeSample) => void;
  sampleIntervalMs?: number;
  /** Use gyroscope fusion when a gyroscope exists. Falls back automatically if it doesn't. */
  fusion?: boolean;
  /**
   * Set false to pause all sensor subscriptions (e.g. screen not focused). Default true.
   * Sensors also pause automatically while the app is in the background.
   */
  enabled?: boolean;
};

async function isAvailable(sensor: { isAvailableAsync(): Promise<boolean> }) {
  try {
    return await sensor.isAvailableAsync();
  } catch {
    return false;
  }
}

function isFieldPlausible(field: Vec3): boolean {
  const strength = length(field);
  const { min, max } = SENSOR_CONFIG.expectedFieldMicroTesla;
  return strength >= min && strength <= max;
}

/**
 * Subscribes to DeviceMotion (OS-fused gravity), the magnetometer and (optionally) the
 * gyroscope, and produces the phone's attitude on every sample.
 *
 * Results are delivered through `onSample` and `latest` (a ref) rather than React state,
 * so 60 Hz updates never cause 60 Hz re-renders.
 */
export function useDeviceAttitude({
  onSample,
  sampleIntervalMs = SENSOR_CONFIG.sampleIntervalMs,
  fusion = SENSOR_CONFIG.fusion.enabled,
  enabled = true,
}: Options = {}) {
  const [status, setStatus] = useState<SensorStatus>("initializing");
  const latest = useRef<AttitudeSample | null>(null);
  const onSampleRef = useRef(onSample);
  const appActive = useAppActive();
  const active = enabled && appActive;

  useEffect(() => {
    onSampleRef.current = onSample;
  }, [onSample]);

  useEffect(() => {
    // Paused: no subscriptions at all. Status and `latest` keep their last values.
    if (!active) return;

    let cancelled = false;
    // Raw readings feed the fusion filter (it smooths by itself; pre-smoothing adds lag).
    // Smoothed readings are used when fusion is off and for diagnostics.
    let rawGravity: Vec3 | null = null;
    let rawField: Vec3 | null = null;
    let smoothGravity: Vec3 | null = null;
    let smoothField: Vec3 | null = null;
    let fusionState: FusionState | null = null;
    let lastGyroTimestamp: number | null = null;
    let receivedData = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const subscriptions: { remove: () => void }[] = [];

    const emit = (attitude: DeviceAttitude, fused: boolean, still: boolean | null = null) => {
      if (!smoothGravity || !smoothField) return;
      const sample: AttitudeSample = {
        attitude,
        gravity: smoothGravity,
        magneticField: smoothField,
        fused,
        magnetometerTrusted: isFieldPlausible(smoothField),
        still,
        timestamp: Date.now(),
      };
      latest.current = sample;
      if (!receivedData) {
        receivedData = true;
        setStatus("ready");
      }
      onSampleRef.current?.(sample);
    };

    // Status is decided by whether data actually arrives, not by permission APIs.
    // DeviceMotion.requestPermissionsAsync() asks for step-counting access
    // (Android ACTIVITY_RECOGNITION, iOS CMPedometer), which orientation sensors don't need.
    // Where a platform really blocks the data (e.g. a browser), the watchdog reports "no-data".
    (async () => {
      const [motionOk, magOk, gyroOk] = await Promise.all([
        isAvailable(DeviceMotion),
        isAvailable(Magnetometer),
        fusion ? isAvailable(Gyroscope) : Promise.resolve(false),
      ]);
      if (cancelled) return;
      if (!motionOk || !magOk) {
        setStatus("unavailable");
        return;
      }
      const useFusion = fusion && gyroOk;

      DeviceMotion.setUpdateInterval(sampleIntervalMs);
      Magnetometer.setUpdateInterval(sampleIntervalMs);

      subscriptions.push(
        Magnetometer.addListener(({ x, y, z }) => {
          rawField = vec3(x, y, z);
          smoothField = lowPass(smoothField, rawField, SENSOR_CONFIG.magneticSmoothing);
        }),
        DeviceMotion.addListener(({ accelerationIncludingGravity: total, acceleration: user }) => {
          if (!total) return;
          // Remove the user's hand motion to keep only gravity (works on iOS and Android).
          const totalVec = vec3(total.x, total.y, total.z);
          rawGravity = user ? sub(totalVec, vec3(user.x, user.y, user.z)) : totalVec;
          smoothGravity = lowPass(smoothGravity, rawGravity, SENSOR_CONFIG.gravitySmoothing);

          if (useFusion || !smoothField) return;
          const attitude = attitudeFromGravityAndField(smoothGravity, smoothField);
          if (attitude) emit(attitude, false);
        }),
      );

      if (useFusion) {
        Gyroscope.setUpdateInterval(sampleIntervalMs);
        subscriptions.push(
          Gyroscope.addListener(({ x, y, z, timestamp }) => {
            const previous = lastGyroTimestamp;
            lastGyroTimestamp = timestamp;
            if (!rawGravity || !rawField || !smoothField) return;

            const measured = attitudeFromGravityAndField(rawGravity, rawField);
            if (!measured) return;
            if (!fusionState) {
              fusionState = initFusion(measured);
              emit(fusionState.attitude, true, false);
              return;
            }

            const dt = previous === null ? 0 : timestamp - previous; // seconds
            if (dt <= 0 || dt > SENSOR_CONFIG.fusion.maxStepSeconds) return;

            fusionState = fuseStep(
              fusionState,
              vec3(x, y, z),
              dt,
              {
                up: normalize(scale(rawGravity, -1)) ?? measured.up,
                north: isFieldPlausible(smoothField) ? measured.north : null,
              },
              SENSOR_CONFIG.fusion,
            );
            emit(fusionState.attitude, true, isStill(fusionState, SENSOR_CONFIG.fusion));
          }),
        );
      }

      watchdog = setTimeout(() => {
        if (!receivedData) setStatus("no-data");
      }, SENSOR_CONFIG.noDataTimeoutMs);
    })();

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      subscriptions.forEach((s) => s.remove());
    };
  }, [sampleIntervalMs, fusion, active]);

  return { status, latest };
}
