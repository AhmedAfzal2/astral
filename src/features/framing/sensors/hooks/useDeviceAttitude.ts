import { DeviceMotion, Gyroscope, Magnetometer } from "expo-sensors";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { SENSOR_CONFIG } from "../config";
import { type FusionState, fuseStep, initFusion, isStill } from "../math/fusion";
import { attitudeFromGravityAndField, type DeviceAttitude } from "../math/orientation";
import { RAD } from "../math/angles";
import { lowPass, normalize, scale, sub, vec3 } from "../math/vector";
import {
  INITIAL_MAGNETIC_STATE,
  isSamplePlausible,
  type MagneticDistrust,
  updateMagneticMonitor,
} from "../math/magnetic";
import type { SensorStatus, Vec3 } from "../types";
import { useAppActive } from "./useAppActive";

export type AttitudeSample = {
  attitude: DeviceAttitude;
  /** Smoothed gravity in device frame, pointing to the ground, m/s². */
  gravity: Vec3;
  /** Smoothed magnetic field in device frame, µT. */
  magneticField: Vec3;
  fused: boolean;
  /** False when the magnetic field looks disturbed (metal nearby) and heading correction is paused. */
  magnetometerTrusted: boolean;
  magneticDistrust: MagneticDistrust | null;
  /** Smoothed dip angle of the field (degrees below horizontal), or null before the first reading. */
  magneticDip: number | null;
  /** Whether the fusion filter treats the phone as still (fast settling). null when fusion is off. */
  still: boolean | null;
  /** Unix time in ms. */
  timestamp: number;
  /**
   * When the sensor measured this sample, in ms on the sensor's own clock (not Unix time).
   * More precise than `timestamp`, which includes the varying delivery delay. null if unknown.
   */
  sensorTime: number | null;
  /**
   * How the phone is really turning: the gyroscope's reading with its learned bias removed, in
   * degrees per second around the device axes. Unlike changes in `attitude`, it ignores compass
   * and gravity corrections. null without gyroscope fusion.
   */
  rotationVelocity: Vec3 | null;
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

/** Magnetometer gaps longer than this (e.g. app paused) count as this long (s). */
const MAX_MAG_STEP_SECONDS = 0.2;

async function isAvailable(sensor: { isAvailableAsync(): Promise<boolean> }) {
  try {
    return await sensor.isAvailableAsync();
  } catch {
    return false;
  }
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
  sampleIntervalMs = Platform.select(SENSOR_CONFIG.sampleIntervalMs),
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
    let magnetic = INITIAL_MAGNETIC_STATE;
    let lastMagTimestamp: number | null = null;
    let rotationRate = 0; // rad/s, from the gyroscope (stays 0 without one)
    let receivedData = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const subscriptions: { remove: () => void }[] = [];

    const emit = (
      attitude: DeviceAttitude,
      fused: boolean,
      still: boolean | null = null,
      sensorTime: number | null = null,
      rotationVelocity: Vec3 | null = null,
    ) => {
      if (!smoothGravity || !smoothField) return;
      const sample: AttitudeSample = {
        attitude,
        gravity: smoothGravity,
        magneticField: smoothField,
        fused,
        magnetometerTrusted: magnetic.trusted,
        magneticDistrust: magnetic.distrust,
        magneticDip: magnetic.smoothedDip,
        still,
        timestamp: Date.now(),
        sensorTime,
        rotationVelocity,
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
        Magnetometer.addListener(({ x, y, z, timestamp }) => {
          rawField = vec3(x, y, z);
          smoothField = lowPass(smoothField, rawField, SENSOR_CONFIG.magneticSmoothing);

          const previous = lastMagTimestamp;
          lastMagTimestamp = timestamp;
          if (!rawGravity) return;
          const dt = previous === null ? 0 : Math.min(Math.max(timestamp - previous, 0), MAX_MAG_STEP_SECONDS);
          magnetic = updateMagneticMonitor(
            magnetic,
            smoothField,
            rawField,
            rawGravity,
            dt,
            rotationRate > SENSOR_CONFIG.magnetic.rotatingFastThreshold,
            SENSOR_CONFIG.magnetic,
          );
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
            rotationRate = Math.hypot(x, y, z);
            const previous = lastGyroTimestamp;
            lastGyroTimestamp = timestamp;
            if (!rawGravity || !rawField || !smoothField) return;

            const measured = attitudeFromGravityAndField(rawGravity, rawField);
            if (!measured) return;
            if (!fusionState) {
              fusionState = initFusion(measured);
              emit(fusionState.attitude, true, false, timestamp * 1000, scale(vec3(x, y, z), RAD));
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
                north: magnetic.trusted && isSamplePlausible(
                  magnetic,
                  rawField,
                  rawGravity,
                  rotationRate > SENSOR_CONFIG.magnetic.rotatingFastThreshold,
                  SENSOR_CONFIG.magnetic,
                )
                  ? measured.north
                  : null,
              },
              SENSOR_CONFIG.fusion,
            );
            emit(
              fusionState.attitude,
              true,
              isStill(fusionState, SENSOR_CONFIG.fusion),
              timestamp * 1000,
              scale(sub(vec3(x, y, z), fusionState.gyroBias), RAD),
            );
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
