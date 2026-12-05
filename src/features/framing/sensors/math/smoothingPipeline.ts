import {
  initialNoiseFloor,
  initialRenderDelay,
  type NoiseFloorSettings,
  type NoiseFloorState,
  type RenderDelaySettings,
  type RenderDelayState,
  updateNoiseFloor,
  updateRenderDelay,
} from "./adaptive";
import type { Quaternion } from "./quaternion";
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
} from "./smoothing";

/**
 * The two halves of useSmoothedRotation as plain functions, so the app and the tests
 * (scripts/sensor-tests) run exactly the same steps: one per sensor reading (JavaScript thread)
 * and one per screen frame (UI thread).
 */

export type SmoothingSettings = {
  /** Starting drawing delay (ms) and gyroscope noise floor (°/s), before anything is learned. */
  interpolationDelayMs: number;
  speedNoiseFloor: number;
  renderDelay: RenderDelaySettings;
  noiseFloor: NoiseFloorSettings;
  maxGapMs: number;
  /** Longest stretch past the newest reading to continue its gyroscope rotation (ms). */
  maxPredictMs: number;
  historyLength: number;
  clockCreepMs: number;
  cutoffPerDegree: number;
  maxStillCutoff: number;
  beta: number;
  derivativeCutoff: number;
};

export type SampleSideState = {
  clock: ClockSync;
  history: PoseSample[];
  noise: NoiseFloorState;
};

export function initialSampleSide(settings: SmoothingSettings): SampleSideState {
  "worklet";
  return { clock: null, history: [], noise: initialNoiseFloor(settings.speedNoiseFloor) };
}

/** A new sensor reading: map its time onto the local clock, store it, learn the noise floor. */
export function acceptSample(
  state: SampleSideState,
  reading: {
    sensorTime: number | null;
    arrival: number;
    orientation: Quaternion;
    /** Gyroscope rotation in °/s (bias removed), or null without a gyroscope. */
    velocity: { x: number; y: number; z: number } | null;
  },
  settings: SmoothingSettings,
): SampleSideState {
  "worklet";
  let clock = state.clock;
  let time = reading.arrival;
  if (reading.sensorTime !== null) {
    const synced = syncClock(clock, reading.sensorTime, reading.arrival, settings.clockCreepMs);
    clock = synced.sync;
    time = synced.localTime;
  }
  const v = reading.velocity;
  const history = addSample(
    state.history,
    { time, orientation: reading.orientation, velocity: v },
    settings.historyLength,
  );
  const noise = v === null ? state.noise : updateNoiseFloor(state.noise, v, time, settings.noiseFloor);
  return { clock, history, noise };
}

export type FrameSideState = {
  clock: ClockSync;
  delay: RenderDelayState;
  filter: OneEuroState | null;
};

export function initialFrameSide(settings: SmoothingSettings): FrameSideState {
  "worklet";
  return {
    clock: null,
    delay: initialRenderDelay(settings.interpolationDelayMs, settings.renderDelay),
    filter: null,
  };
}

/**
 * One screen frame: map the frame time onto the local clock, learn the drawing delay from how
 * old the newest reading is, then blend and smooth. `orientation` is null until a reading exists.
 */
export function renderFrame(
  state: FrameSideState,
  history: readonly PoseSample[],
  noiseFloor: number,
  frameTimestamp: number,
  now: number,
  fieldOfView: number,
  settings: SmoothingSettings,
): { state: FrameSideState; orientation: Quaternion | null } {
  "worklet";
  const synced = syncClock(state.clock, frameTimestamp, now, settings.clockCreepMs);
  const newest = history[history.length - 1];
  if (!newest) return { state: { ...state, clock: synced.sync }, orientation: null };

  const delay = updateRenderDelay(state.delay, synced.localTime - newest.time, synced.localTime, settings.renderDelay);
  const renderTime = synced.localTime - delay.delay;
  const pose = poseAt(history, renderTime, settings.maxGapMs, settings.maxPredictMs);
  if (pose === null) return { state: { clock: synced.sync, delay, filter: state.filter }, orientation: null };

  const filter = oneEuroStep(
    state.filter,
    pose,
    synced.localTime,
    {
      minCutoff: minCutoffForFieldOfView(fieldOfView, settings.cutoffPerDegree, settings.maxStillCutoff),
      beta: settings.beta,
      derivativeCutoff: settings.derivativeCutoff,
      speedNoiseFloor: noiseFloor,
      resetAfterMs: settings.maxGapMs,
    },
    speedAt(history, renderTime),
  );
  return { state: { clock: synced.sync, delay, filter }, orientation: filter.orientation };
}
