// Replays real sensor recordings through the smoothing math, exactly as useSmoothedRotation
// does on the phone. Recording format, one sample per line:
// sensorTimeMs,arrivalMs,w,x,y,z[,gyroSpeedDegPerSec]

const fs = require("fs");

const SCREEN_DP = 411;
const STILL_TARGETS = { 1: 2, 5: 1, 40: 1 };

function loadRecording(csvPath) {
  return fs
    .readFileSync(csvPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(",").map(Number))
    .filter((row) => row.length >= 6)
    .map(([sensorTime, arrival, w, x, y, z, speed]) => ({
      sensorTime,
      arrival,
      orientation: { w, x, y, z },
      speed: Number.isFinite(speed) ? speed : null,
    }));
}

function spreadDeg(directions) {
  const mean = [0, 0, 0];
  for (const d of directions) for (let i = 0; i < 3; i++) mean[i] += d[i];
  const n = Math.hypot(...mean);
  let sum = 0;
  for (const d of directions) {
    const cos = (d[0] * mean[0] + d[1] * mean[1] + d[2] * mean[2]) / n;
    sum += Math.acos(Math.min(1, cos)) ** 2;
  }
  return (Math.sqrt(sum / directions.length) * 180) / Math.PI;
}

/** Shake as the Sensor Lab shows it: median wobble in 2 s windows of readings 33 ms apart. */
function shakeDeg(directions) {
  const window = 60, spreads = [];
  for (let i = 0; i + window <= directions.length; i += 15) spreads.push(spreadDeg(directions.slice(i, i + window)));
  return spreads.slice().sort((a, b) => a - b)[Math.floor(spreads.length / 2)];
}

/**
 * Runs the hook's pipeline over a recording at 90 Hz. Returns one entry per frame with the
 * time (ms since the recording started), the smoothed orientation and the raw orientation
 * the smoothing was given.
 */
function replay({ Sm }, settings, rows, fov) {
  const filterSettings = {
    minCutoff: Sm.minCutoffForFieldOfView(fov, settings.cutoffPerDegree, settings.maxStillCutoff),
    beta: settings.beta,
    derivativeCutoff: settings.derivativeCutoff,
    speedNoiseFloor: settings.speedNoiseFloor,
    resetAfterMs: settings.maxGapMs,
  };
  let history = [], sync = null, state = null, k = 0;
  const frames = [];
  const first = rows[0].arrival, last = rows[rows.length - 1].arrival;
  for (let now = first + 100; now < last; now += 1000 / 90) {
    while (k < rows.length && rows[k].arrival <= now) {
      const row = rows[k++];
      const synced = Sm.syncClock(sync, row.sensorTime, row.arrival, settings.clockCreepMs);
      sync = synced.sync;
      history = Sm.addSample(history, { time: synced.localTime, orientation: row.orientation, speed: row.speed }, settings.historyLength);
    }
    const renderTime = now - settings.interpolationDelayMs;
    const pose = Sm.poseAt(history, renderTime, settings.maxGapMs);
    if (!pose) continue;
    state = Sm.oneEuroStep(state, pose, now, filterSettings, Sm.speedAt(history, renderTime));
    frames.push({ time: now - first, smoothed: state.orientation, raw: pose });
  }
  return frames;
}

/** Phone lying still: shake must meet the same targets as the Sensor Lab card. */
function runStillReplay(lib, settings, csvPath, { quiet = false } = {}) {
  const rows = loadRecording(csvPath);
  const failed = [];
  for (const fov of Object.keys(STILL_TARGETS).map(Number)) {
    const frames = replay(lib, settings, rows, fov);
    const forward = (q) => {
      const f = lib.Q.axesFromQuaternion(q).f;
      return [f.east, f.north, f.up];
    };
    const raw = [], smoothed = [];
    for (let i = 180; i < frames.length; i += 3) {
      raw.push(forward(frames[i].raw));
      smoothed.push(forward(frames[i].smoothed));
    }
    const toDp = (deg) => (deg * SCREEN_DP) / fov;
    const result = toDp(shakeDeg(smoothed));
    const ok = result <= STILL_TARGETS[fov];
    if (!ok) failed.push(`still recording shake at ${fov} deg zoom`);
    if (!quiet) {
      console.log(
        `${ok ? "PASS" : "FAIL"}  still on a table, shake at ${fov} deg zoom (target <= ${STILL_TARGETS[fov]} dp)  ` +
          `(${result.toFixed(2)} dp, unfiltered ${toDp(shakeDeg(raw)).toFixed(2)} dp)`,
      );
    }
  }
  return failed;
}

/**
 * Hand-held recording with known phases (seconds since the start).
 * - Held still by hand: the view must follow the hand (smoothed stays within 30% of the
 *   hand's own wobble from the raw direction) rather than smoothing it away.
 * - Aiming and turning: the view may trail the phone by at most 100 ms.
 */
function runMovingReplay(lib, settings, csvPath, phases, { quiet = false } = {}) {
  const rows = loadRecording(csvPath);
  const frames = replay(lib, settings, rows, 5);
  const angleDeg = (a, b) => (lib.Q.angleBetween(a, b) * 180) / Math.PI;
  const inPhase = ([from, to]) => frames.filter((f) => f.time >= from * 1000 && f.time < to * 1000);
  const failed = [];
  const report = (name, ok, detail) => {
    if (!ok) failed.push(name);
    if (!quiet) console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${detail})`);
  };

  for (const phase of phases.handHeld) {
    const f = inPhase(phase);
    const mean = (pick) => f.reduce((a, x) => a + pick(x), 0) / f.length;
    const reference = f[Math.floor(f.length / 2)].raw;
    const tremor = Math.sqrt(mean((x) => angleDeg(x.raw, reference) ** 2));
    const error = Math.sqrt(mean((x) => angleDeg(x.smoothed, x.raw) ** 2));
    report(
      `held by hand ${phase[0]}-${phase[1]} s: view follows the hand (target <= 30% of tremor)`,
      error <= 0.3 * tremor,
      `${((100 * error) / tremor).toFixed(0)}% of ${tremor.toFixed(3)} deg tremor`,
    );
  }

  // Lag: how far back in time the raw direction must be shifted to best match the view.
  const rawAt = (time) => {
    let lo = 0, hi = frames.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].time <= time) lo = mid;
      else hi = mid;
    }
    return frames[lo].raw;
  };
  for (const [name, phase] of phases.moving) {
    const f = inPhase(phase);
    let best = 0, bestError = Infinity;
    for (let shift = 0; shift <= 300; shift += 5) {
      const error = f.reduce((a, x) => a + angleDeg(x.smoothed, rawAt(x.time - shift)) ** 2, 0);
      if (error < bestError) {
        bestError = error;
        best = shift;
      }
    }
    report(`${name}: view trails the phone by <= 100 ms`, best <= 100, `${best} ms behind the unsmoothed view`);
  }
  return failed;
}

module.exports = { runMovingReplay, runStillReplay, shakeDeg };
