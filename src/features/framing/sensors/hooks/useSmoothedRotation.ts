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
import type { PoseSample } from "../math/smoothing";
import {
  acceptSample,
  type FrameSideState,
  initialFrameSide,
  initialSampleSide,
  renderFrame,
} from "../math/smoothingPipeline";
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
  const noiseFloor = useSharedValue<number>(config.speedNoiseFloor);
  const renderDelay = useSharedValue<number>(config.interpolationDelayMs);
  const frameSide = useSharedValue<FrameSideState>(initialFrameSide(config));
  const sampleSide = useRef(initialSampleSide(config));
  const view = useDerivedValue(() =>
    typeof fieldOfView === "number" ? fieldOfView : fieldOfView.get(),
  );

  const onSample = useCallback(
    (sample: PipelineSample) => {
      const next = acceptSample(
        sampleSide.current,
        {
          sensorTime: sample.sensorTime,
          arrival: performance.now(),
          orientation: quaternionFromAxes(sample.rotation),
          velocity: sample.rotationVelocity,
        },
        config,
      );
      if (next.noise.floor !== sampleSide.current.noise.floor) noiseFloor.set(next.noise.floor);
      sampleSide.current = next;
      history.set(next.history);
    },
    [history, noiseFloor],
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
      const result = renderFrame(
        frameSide.get(),
        history.get(),
        noiseFloor.get(),
        frame.timestamp,
        performance.now(),
        view.get(),
        config,
      );
      frameSide.set(result.state);
      renderDelay.set(result.state.delay.delay);
      if (result.orientation !== null) camera.set(axesFromQuaternion(result.orientation));
    },
    [camera, frameSide, history, noiseFloor, renderDelay, view],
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
    /** Learned on this phone (diagnostics): gyroscope noise floor (°/s) and drawing delay (ms). */
    learned: { noiseFloor, renderDelay },
  };
}
