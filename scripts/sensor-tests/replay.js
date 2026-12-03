// Replays a real sensor recording through the smoothing math, exactly as useSmoothedRotation
// does on the phone, and measures shake the same way as the Sensor Lab "Smoothing" card.
// Recording format, one sample per line: sensorTimeMs,arrivalMs,w,x,y,z

const fs = require("fs");

const SCREEN_DP = 411;
const TARGETS = { 1: 2, 5: 1, 40: 1 };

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

function runReplay({ Q, Sm }, settings, csvPath, { quiet = false } = {}) {
  const rows = fs
    .readFileSync(csvPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(",").map(Number))
    .filter((row) => row.length === 6);
  const forward = (q) => {
    const f = Q.axesFromQuaternion(q).f;
    return [f.east, f.north, f.up];
  };
  const failed = [];

  for (const fov of Object.keys(TARGETS).map(Number)) {
    const filterSettings = {
      minCutoff: Sm.minCutoffForFieldOfView(fov, settings.cutoffPerDegree, settings.maxStillCutoff),
      beta: settings.beta,
      derivativeCutoff: settings.derivativeCutoff,
      resetAfterMs: settings.maxGapMs,
    };
    let history = [], sync = null, state = null, k = 0;
    const raw = [], smoothed = [];
    const first = rows[0][1], last = rows[rows.length - 1][1];
    let nextReading = first + 2000;
    for (let now = first + 100; now < last; now += 1000 / 90) {
      while (k < rows.length && rows[k][1] <= now) {
        const [sensorTime, arrival, w, x, y, z] = rows[k++];
        const synced = Sm.syncClock(sync, sensorTime, arrival, settings.clockCreepMs);
        sync = synced.sync;
        history = Sm.addSample(history, { time: synced.localTime, orientation: { w, x, y, z } }, settings.historyLength);
      }
      const pose = Sm.poseAt(history, now - settings.interpolationDelayMs, settings.maxGapMs);
      if (!pose) continue;
      state = Sm.oneEuroStep(state, pose, now, filterSettings);
      if (now >= nextReading) {
        nextReading += 33;
        const [, , w, x, y, z] = rows[k - 1];
        raw.push(forward({ w, x, y, z }));
        smoothed.push(forward(state.orientation));
      }
    }
    const toDp = (deg) => (deg * SCREEN_DP) / fov;
    const result = toDp(shakeDeg(smoothed));
    const ok = result <= TARGETS[fov];
    if (!ok) failed.push(`real recording shake at ${fov} deg zoom`);
    if (!quiet) {
      console.log(
        `${ok ? "PASS" : "FAIL"}  real recording, shake at ${fov} deg zoom (target <= ${TARGETS[fov]} dp)  ` +
          `(${result.toFixed(2)} dp, unfiltered ${toDp(shakeDeg(raw)).toFixed(2)} dp)`,
      );
    }
  }
  return failed;
}

/** Shake as the Sensor Lab shows it: median wobble in 2 s windows of readings 33 ms apart. */
function shakeDeg(directions) {
  const window = 60, spreads = [];
  for (let i = 0; i + window <= directions.length; i += 15) spreads.push(spreadDeg(directions.slice(i, i + window)));
  return spreads.slice().sort((a, b) => a - b)[Math.floor(spreads.length / 2)];
}

module.exports = { runReplay, shakeDeg };
