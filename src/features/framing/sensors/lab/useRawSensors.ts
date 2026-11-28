import { Accelerometer, Gyroscope, Magnetometer } from "expo-sensors";
import { useCallback, useEffect, useRef } from "react";
import { SENSOR_CONFIG } from "../config";
import { RAD } from "../math/angles";
import { useAppActive } from "../hooks/useAppActive";
import type { Vec3 } from "../types";

type Channel = { value: Vec3; hz: number };

export type RawSensorSnapshot = {
  accelerometer: Channel;
  gyroscope: Channel;
  magnetometer: Channel;
  /** Gyroscope rates added up per axis since the last reset, in degrees. Should stay near 0 when still. */
  gyroDrift: Vec3;
  gyroDriftSeconds: number;
};

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };
const EMPTY_CHANNEL: Channel = { value: ZERO, hz: 0 };

/** Starting value before any sensor sample arrives. */
export const EMPTY_RAW_SNAPSHOT: RawSensorSnapshot = {
  accelerometer: EMPTY_CHANNEL,
  gyroscope: EMPTY_CHANNEL,
  magnetometer: EMPTY_CHANNEL,
  gyroDrift: ZERO,
  gyroDriftSeconds: 0,
};

/**
 * Diagnostics only: raw readings, measured sample rates, and gyro drift.
 * @param enabled Set false to pause (e.g. screen not focused). Also pauses in the background.
 */
export function useRawSensors(enabled = true, intervalMs = SENSOR_CONFIG.sampleIntervalMs) {
  const snapshot = useRef<RawSensorSnapshot>(EMPTY_RAW_SNAPSHOT);
  const drift = useRef({ angle: ZERO, start: 0, lastTimestamp: 0 });

  const appActive = useAppActive();
  const active = enabled && appActive;

  const resetDrift = useCallback(() => {
    drift.current = { angle: ZERO, start: 0, lastTimestamp: 0 };
  }, []);

  useEffect(() => {
    if (!active) return;

    // Replace (never mutate) the snapshot so throttled UI copies see a new object.
    const update = (patch: Partial<RawSensorSnapshot>) => {
      snapshot.current = { ...snapshot.current, ...patch };
    };
    const counts = { accelerometer: 0, gyroscope: 0, magnetometer: 0 };
    const sensors = { accelerometer: Accelerometer, gyroscope: Gyroscope, magnetometer: Magnetometer };

    const subs = (Object.keys(sensors) as (keyof typeof sensors)[]).map((key) => {
      sensors[key].setUpdateInterval(intervalMs);
      return sensors[key].addListener(({ x, y, z }) => {
        counts[key] += 1;
        update({ [key]: { ...snapshot.current[key], value: { x, y, z } } });
      });
    });

    // Integrate gyro rate × time (rad/s × s) to measure drift. Timestamps are in seconds.
    // The first sample after (re)subscribing only sets the time base, so a pause
    // is never integrated as one huge step.
    let firstSample = true;
    subs.push(
      Gyroscope.addListener(({ x, y, z, timestamp }) => {
        const d = drift.current;
        if (d.lastTimestamp === 0) {
          d.start = timestamp;
        } else if (!firstSample) {
          const dt = timestamp - d.lastTimestamp;
          d.angle = { x: d.angle.x + x * dt, y: d.angle.y + y * dt, z: d.angle.z + z * dt };
        }
        firstSample = false;
        d.lastTimestamp = timestamp;
        update({
          gyroDrift: { x: d.angle.x * RAD, y: d.angle.y * RAD, z: d.angle.z * RAD },
          gyroDriftSeconds: timestamp - d.start,
        });
      }),
    );

    // Measured sample rate, refreshed once per second.
    const rateTimer = setInterval(() => {
      (Object.keys(counts) as (keyof typeof counts)[]).forEach((key) => {
        update({ [key]: { ...snapshot.current[key], hz: counts[key] } });
        counts[key] = 0;
      });
    }, 1000);

    return () => {
      clearInterval(rateTimer);
      subs.forEach((s) => s.remove());
    };
  }, [intervalMs, active]);

  return { snapshot, resetDrift };
}
