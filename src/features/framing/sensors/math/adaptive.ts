/**
 * Smoothing settings learned on each phone at runtime, so nothing depends on one phone model.
 */

export type NoiseFloorSettings = {
  /**
   * Readings per measurement window. A fixed count (not a fixed time) makes every phone's
   * estimate equally precise, whatever its sensor rate.
   */
  windowSamples: number;
  /** How long a window's result is remembered (ms). */
  horizonMs: number;
  /**
   * The floor is the median of this many quietest windows: the single quietest one would
   * read low, because each window's own estimate is a little noisy.
   */
  quietWindows: number;
  /** Noise level of a window = mean + this many standard deviations of its speeds. */
  spreads: number;
  /**
   * A window only counts as noise if the rotation it adds up to (with direction) is at most
   * this fraction of the rotation measured in it. Random noise cancels out (~0.14 for 60
   * readings); real movement, even slow, does not (~1). The same on every phone.
   */
  maxSteadiness: number;
  /** Physical limits (degrees/second). Windows above the maximum are movement, not noise. */
  min: number;
  max: number;
};

export type NoiseFloorState = {
  floor: number;
  count: number;
  sum: number;
  sumSquares: number;
  /** Rotation added up with direction over the window. */
  net: { x: number; y: number; z: number };
  /** Noise level of each recent complete window, oldest first. */
  recent: readonly { time: number; level: number }[];
};

export function initialNoiseFloor(floor: number): NoiseFloorState {
  "worklet";
  return { floor, count: 0, sum: 0, sumSquares: 0, net: { x: 0, y: 0, z: 0 }, recent: [] };
}

/**
 * Gyroscope noise floor ("still" speed) by quietest-window estimation: the quietest windows in
 * the recent past are the sensor's own noise. A window counts only if it is below `max` (hand
 * tremor is far above) and goes nowhere (slow steady aiming does not). Until enough such
 * windows are seen, the floor keeps its previous value.
 */
export function updateNoiseFloor(
  state: NoiseFloorState,
  velocity: { x: number; y: number; z: number },
  time: number,
  settings: NoiseFloorSettings,
): NoiseFloorState {
  "worklet";
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  const count = state.count + 1;
  const sum = state.sum + speed;
  const sumSquares = state.sumSquares + speed * speed;
  const net = { x: state.net.x + velocity.x, y: state.net.y + velocity.y, z: state.net.z + velocity.z };
  if (count < settings.windowSamples) return { ...state, count, sum, sumSquares, net };

  const mean = sum / count;
  const level = mean + settings.spreads * Math.sqrt(Math.max(0, sumSquares / count - mean * mean));
  const steadiness = sum > 0 ? Math.hypot(net.x, net.y, net.z) / sum : 0;
  const kept = state.recent.filter((w) => time - w.time <= settings.horizonMs);
  const recent = steadiness <= settings.maxSteadiness ? [...kept, { time, level }] : kept;
  const quiet = recent
    .map((w) => w.level)
    .filter((l) => l <= settings.max)
    .sort((a, b) => a - b)
    .slice(0, settings.quietWindows);
  const floor =
    quiet.length === settings.quietWindows
      ? Math.max(settings.min, quiet[Math.floor(quiet.length / 2)])
      : state.floor;
  return { floor, count: 0, sum: 0, sumSquares: 0, net: { x: 0, y: 0, z: 0 }, recent };
}

export type RenderDelaySettings = {
  /** Fraction of frames that must have a reading newer than the drawing time. */
  coverage: number;
  /** Added on top of the measured age (ms). */
  marginMs: number;
  minMs: number;
  maxMs: number;
  /** How long a measured age keeps counting (ms). */
  memoryMs: number;
  /** Frames to measure before the delay starts adapting. */
  warmupFrames: number;
  /**
   * Fastest allowed change (ms of delay per second), so the view never visibly jumps. Growing
   * is faster than shrinking: too short a delay stutters, too long only adds a little lag.
   */
  maxIncreasePerSecond: number;
  maxDecreasePerSecond: number;
};

export type RenderDelayState = {
  delay: number;
  /** Fading histogram of the newest reading's age, 1 ms per bucket up to maxMs. */
  ages: readonly number[];
  frames: number;
  time: number;
};

export function initialRenderDelay(delay: number, settings: RenderDelaySettings): RenderDelayState {
  "worklet";
  return { delay, ages: new Array<number>(Math.ceil(settings.maxMs) + 1).fill(0), frames: 0, time: -1 };
}

/**
 * Drawing delay from the measured age of the newest reading at each frame: just long enough
 * that `coverage` of frames always have a reading on both sides of the drawing time.
 * It follows sensor rate, delivery jitter and JavaScript load on any phone.
 */
export function updateRenderDelay(
  state: RenderDelayState,
  newestAge: number,
  time: number,
  settings: RenderDelaySettings,
): RenderDelayState {
  "worklet";
  if (state.time < 0) return { ...state, time };
  const dt = Math.max(0, time - state.time);
  const fade = Math.exp(-dt / settings.memoryMs);
  const ages = state.ages.map((w) => w * fade);
  const bucket = Math.min(ages.length - 1, Math.max(0, Math.ceil(newestAge)));
  ages[bucket] += 1;
  const frames = state.frames + 1;
  if (frames < settings.warmupFrames) return { ...state, ages, frames, time };

  let total = 0;
  for (const w of ages) total += w;
  let covered = 0;
  let percentile = ages.length - 1;
  for (let i = 0; i < ages.length; i++) {
    covered += ages[i];
    if (covered >= settings.coverage * total) {
      percentile = i;
      break;
    }
  }
  const target = Math.min(settings.maxMs, Math.max(settings.minMs, percentile + settings.marginMs));
  const up = (settings.maxIncreasePerSecond * dt) / 1000;
  const down = (settings.maxDecreasePerSecond * dt) / 1000;
  const delay = state.delay + Math.max(-down, Math.min(up, target - state.delay));
  return { delay, ages, frames, time };
}
