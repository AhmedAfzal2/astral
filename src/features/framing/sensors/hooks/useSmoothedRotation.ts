import { useCallback, useEffect, useRef } from "react";
import {
  type FrameInfo,
  type SharedValue,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import { SENSOR_CONFIG } from "../config";
import { axesFromQuaternion, type CameraAxes, quaternionFromAxes } from "../math/quaternion";
import {
  addSample,
  type ClockSync,
  minCutoffForFieldOfView,
  type OneEuroState,
  oneEuroStep,
  type PoseSample,
  poseAt,
  speedAt,
  syncClock,
} from "../math/smoothing";
import { type PipelineSample, usePointingOutput } from "./usePointingPipeline";

type Options = {
  /** Degrees of sky across the screen width. Zoomed in = steadier. */
  fieldOfView: number | Readonly<SharedValue<number>>;
  fusion?: boolean;
  /** Set false to pause sensors and the frame loop (e.g. screen not focused). Default true. */
  enabled?: boolean;
};

const selectSample = (sample: PipelineSample) => sample;
const config = SENSOR_CONFIG.smoothing;

/**
 * The phone's rotation (r / u / f in true-north East-North-Up), updated on every screen
 * refresh on the UI thread: blended between sensor samples and steadied when still.
 * Read `camera` in worklets (e.g. Skia or Reanimated drawing); it never re-renders React.
 */
export function useSmoothedRotation({ fieldOfView, fusion, enabled = true }: Options) {
  const camera = useSharedValue<CameraAxes | null>(null);
  const history = useSharedValue<PoseSample[]>([]);
  const filter = useSharedValue<OneEuroState | null>(null);
  const frameClock = useSharedValue<ClockSync>(null);
  const sensorClock = useRef<ClockSync>(null);
  const samples = useRef<PoseSample[]>([]);
  const view = useDerivedValue(() =>
    typeof fieldOfView === "number" ? fieldOfView : fieldOfView.get(),
  );

  const onSample = useCallback(
    (sample: PipelineSample) => {
      const arrival = performance.now();
      let time = arrival;
      if (sample.sensorTime !== null) {
        const synced = syncClock(sensorClock.current, sample.sensorTime, arrival, config.clockCreepMs);
        sensorClock.current = synced.sync;
        time = synced.localTime;
      }
      samples.current = addSample(
        samples.current,
        { time, orientation: quaternionFromAxes(sample.rotation), speed: sample.rotationSpeed },
        config.historyLength,
      );
      history.set(samples.current);
    },
    [history],
  );

  const { attitude, location } = usePointingOutput(selectSample, {
    onPointing: onSample,
    publishIntervalMs: 0,
    fusion,
    enabled,
  });

  const onFrame = useCallback(
    (frame: FrameInfo) => {
      "worklet";
      const synced = syncClock(frameClock.get(), frame.timestamp, performance.now(), config.clockCreepMs);
      frameClock.set(synced.sync);
      const samples = history.get();
      const renderTime = synced.localTime - config.interpolationDelayMs;
      const pose = poseAt(samples, renderTime, config.maxGapMs);
      if (pose === null) return;
      const next = oneEuroStep(
        filter.get(),
        pose,
        synced.localTime,
        {
          minCutoff: minCutoffForFieldOfView(view.get(), config.cutoffPerDegree, config.maxStillCutoff),
          beta: config.beta,
          derivativeCutoff: config.derivativeCutoff,
          speedNoiseFloor: config.speedNoiseFloor,
          resetAfterMs: config.maxGapMs,
        },
        speedAt(samples, renderTime),
      );
      filter.set(next);
      camera.set(axesFromQuaternion(next.orientation));
    },
    [camera, filter, frameClock, history, view],
  );

  const frameLoop = useFrameCallback(onFrame, enabled);
  useEffect(() => {
    frameLoop.setActive(enabled);
  }, [enabled, frameLoop]);

  return {
    status: attitude.status,
    /** Smoothed camera axes, updated every frame on the UI thread (null until the first sample). */
    camera,
    /** null until the GPS location is known. */
    observer: location.observer,
    /** null = true-north correction not known yet (magnetic north is used meanwhile). */
    declination: location.declination,
  };
}
