import { type Quaternion, slerp, turnByDeviceRate } from "./quaternion";

type Rate = { x: number; y: number; z: number };

/**
 * An orientation and when it was measured, in local clock milliseconds, with the gyroscope's
 * rotation rate around the device axes (degrees per second), or null without a gyroscope.
 */
export type PoseSample = { time: number; orientation: Quaternion; velocity: Rate | null };

/**
 * Maps sensor timestamps onto the local clock. Delivery to JavaScript is delayed by a
 * varying amount, so the smallest delay seen is used (it creeps up slowly to follow drift).
 */
export type ClockSync = { offset: number } | null;

export function syncClock(
  sync: ClockSync,
  sensorTime: number,
  arrivalTime: number,
  creepMs: number,
): { sync: ClockSync; localTime: number } {
  "worklet";
  const measured = arrivalTime - sensorTime;
  const offset = sync === null ? measured : Math.min(sync.offset + creepMs, measured);
  return { sync: { offset }, localTime: sensorTime + offset };
}

/** Adds a sample, keeping the newest `maxLength`. Out-of-order or repeated times are ignored. */
export function addSample(
  history: readonly PoseSample[],
  sample: PoseSample,
  maxLength: number,
): PoseSample[] {
  "worklet";
  const newest = history[history.length - 1];
  if (newest && sample.time <= newest.time) return history.slice();
  const next = history.slice(Math.max(0, history.length - maxLength + 1));
  next.push(sample);
  return next;
}

/**
 * Orientation at `time`, blended between the samples just before and after it.
 * Before the first sample it holds that sample. Past the newest one it continues that sample's
 * measured gyroscope rotation for up to `maxPredictMs` (so a late reading does not freeze the
 * view for a frame), then holds. Across a gap longer than `maxGapMs` (e.g. the app was paused)
 * it jumps instead of sweeping.
 */
export function poseAt(
  history: readonly PoseSample[],
  time: number,
  maxGapMs: number,
  maxPredictMs = 0,
): Quaternion | null {
  "worklet";
  if (history.length === 0) return null;
  const first = history[0];
  const last = history[history.length - 1];
  if (time <= first.time) return first.orientation;
  if (time >= last.time) {
    if (last.velocity === null) return last.orientation;
    const ahead = Math.min(time - last.time, maxPredictMs);
    return turnByDeviceRate(last.orientation, last.velocity, ahead / 1000);
  }
  for (let i = history.length - 1; i > 0; i--) {
    const before = history[i - 1];
    const after = history[i];
    if (time >= before.time) {
      const span = after.time - before.time;
      if (span > maxGapMs) return after.orientation;
      return slerp(before.orientation, after.orientation, (time - before.time) / span);
    }
  }
  return last.orientation;
}

const speedOf = (v: Rate | null) => {
  "worklet";
  return v === null ? null : Math.hypot(v.x, v.y, v.z);
};

/** Gyroscope speed at `time` (degrees per second), blended like `poseAt`. null without one. */
export function speedAt(history: readonly PoseSample[], time: number): number | null {
  "worklet";
  if (history.length === 0) return null;
  const first = history[0];
  const last = history[history.length - 1];
  if (time <= first.time) return speedOf(first.velocity);
  if (time >= last.time) return speedOf(last.velocity);
  for (let i = history.length - 1; i > 0; i--) {
    const before = history[i - 1];
    const after = history[i];
    if (time >= before.time) {
      const a = speedOf(before.velocity);
      const b = speedOf(after.velocity);
      if (a === null || b === null) return b;
      return a + ((time - before.time) / (after.time - before.time)) * (b - a);
    }
  }
  return speedOf(last.velocity);
}

export type OneEuroSettings = {
  /** Cutoff when still (Hz). Lower = steadier. */
  minCutoff: number;
  /** How fast the cutoff rises with rotation speed (Hz per degree/second). Higher = less lag. */
  beta: number;
  /** Cutoff used to smooth the speed (Hz). */
  derivativeCutoff: number;
  /** Gyroscope speeds up to this (degrees/second) are sensor noise, not movement. */
  speedNoiseFloor: number;
  /** After a gap longer than this, restart from the input instead of easing toward it. */
  resetAfterMs: number;
};

/** Angular velocity in degrees per second, as a vector (its direction is the rotation axis). */
type AngularVelocity = { x: number; y: number; z: number };

export type OneEuroState = {
  orientation: Quaternion;
  /** The previous input, to measure how fast the phone itself is turning. */
  input: Quaternion;
  velocity: AngularVelocity;
  /** Smoothed rotation speed in degrees per second. */
  speed: number;
  time: number;
};

function smoothingFactor(dtSeconds: number, cutoffHz: number): number {
  "worklet";
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSeconds);
}

/** Rotation from `from` to `to` as a vector in degrees (axis times angle), the short way. */
function rotationVector(from: Quaternion, to: Quaternion): AngularVelocity {
  "worklet";
  let w = to.w * from.w + to.x * from.x + to.y * from.y + to.z * from.z;
  let x = -to.w * from.x + to.x * from.w - to.y * from.z + to.z * from.y;
  let y = -to.w * from.y + to.x * from.z + to.y * from.w - to.z * from.x;
  let z = -to.w * from.z - to.x * from.y + to.y * from.x + to.z * from.w;
  if (w < 0) {
    w = -w;
    x = -x;
    y = -y;
    z = -z;
  }
  const s = Math.hypot(x, y, z);
  const scale = s < 1e-12 ? 2 : (2 * Math.atan2(s, w)) / s;
  const k = (scale * 180) / Math.PI;
  return { x: x * k, y: y * k, z: z * k };
}

/**
 * One Euro filter on orientations (Casiez et al., 2012): heavy smoothing when still,
 * light smoothing when moving. A first-order filter, so it never overshoots.
 *
 * Speed comes from the gyroscope when available (`measuredSpeed`): it measures real rotation,
 * so the slow drift from compass and gravity corrections can't pass for movement, and a phone
 * on a mount is told apart from one held by hand. Without a gyroscope, speed is estimated from
 * how much the input changes between frames, smoothed as a vector so wobble averages out.
 */
export function oneEuroStep(
  state: OneEuroState | null,
  input: Quaternion,
  time: number,
  settings: OneEuroSettings,
  measuredSpeed: number | null = null,
): OneEuroState {
  "worklet";
  if (state === null || time - state.time > settings.resetAfterMs) {
    return { orientation: input, input, velocity: { x: 0, y: 0, z: 0 }, speed: measuredSpeed ?? 0, time };
  }
  const dt = (time - state.time) / 1000;
  if (dt <= 0) return state;
  const a = smoothingFactor(dt, settings.derivativeCutoff);
  let velocity = state.velocity;
  let speed: number;
  if (measuredSpeed !== null) {
    speed = state.speed + a * (measuredSpeed - state.speed);
  } else {
    const change = rotationVector(state.input, input);
    velocity = {
      x: state.velocity.x + a * (change.x / dt - state.velocity.x),
      y: state.velocity.y + a * (change.y / dt - state.velocity.y),
      z: state.velocity.z + a * (change.z / dt - state.velocity.z),
    };
    speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  }
  const moving = Math.max(0, speed - settings.speedNoiseFloor);
  const cutoff = settings.minCutoff + settings.beta * moving;
  return {
    orientation: slerp(state.orientation, input, smoothingFactor(dt, cutoff)),
    input,
    velocity,
    speed,
    time,
  };
}

/** Steadier when zoomed in: the still cutoff scales with the field of view. */
export function minCutoffForFieldOfView(
  fieldOfViewDegrees: number,
  cutoffPerDegree: number,
  maxCutoff: number,
): number {
  "worklet";
  return Math.min(maxCutoff, Math.max(0, fieldOfViewDegrees) * cutoffPerDegree);
}
