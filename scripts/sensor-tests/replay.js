// Replays real sensor recordings through the smoothing math, exactly as useSmoothedRotation
// does on the phone. Recording format, one sample per line:
// sensorTimeMs,arrivalMs,w,x,y,z,gyroX,gyroY,gyroZ (gyroscope in deg/s, bias removed)

const fs = require("fs");

const SCREEN_DP = 411;
const STILL_TARGETS = { 1: 2, 5: 1, 40: 1 };

function loadRecording(csvPath) {
  return fs
    .readFileSync(csvPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(",").map(Number))
    .filter((row) => row.length === 9)
    .map(([sensorTime, arrival, w, x, y, z, gx, gy, gz]) => ({
      sensorTime,
      arrival,
      orientation: { w, x, y, z },
      velocity: { x: gx, y: gy, z: gz },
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
 * Runs the app's own pipeline (smoothingPipeline.ts) over a recording at 90 Hz. Returns one
 * entry per frame with the time (ms since the recording started), the smoothed orientation,
 * the raw orientation at the same drawing time, and the learned settings.
 */
function replay({ Sm, P }, settings, rows, fov) {
  let side = P.initialSampleSide(settings);
  let frameSide = P.initialFrameSide(settings);
  let k = 0;
  const frames = [];
  const first = rows[0].arrival, last = rows[rows.length - 1].arrival;
  for (let now = first + 100; now < last; now += 1000 / 90) {
    while (k < rows.length && rows[k].arrival <= now) {
      side = P.acceptSample(side, rows[k++], settings);
    }
    const result = P.renderFrame(frameSide, side.history, side.noise.floor, now, now, fov, settings);
    frameSide = result.state;
    if (!result.orientation) continue;
    const renderTime = now + frameSide.clock.offset - frameSide.delay.delay;
    const raw = Sm.poseAt(side.history, renderTime, settings.maxGapMs);
    const outOfReadings = renderTime > side.history[side.history.length - 1].time;
    const speedSignal = frameSide.filter ? frameSide.filter.speed : 0;
    frames.push({ time: now - first, smoothed: result.orientation, raw, floor: side.noise.floor, delay: frameSide.delay.delay, outOfReadings, speedSignal });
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

  // Gyroscope prediction on real data, over every pair of readings while the phone turns.
  // 1. Correctness: turning each reading by the next reading's rate (the rate the fusion itself
  //    used) must land almost on the next reading. This proves the gyroscope's axes and the
  //    orientation's axes match on a real phone; only the compass/gravity corrections remain.
  // 2. Usefulness: the app only knows the previous rate, and the hand speeds up and slows down
  //    between readings, so it cannot be as close; it must still at least halve the error of
  //    freezing on the previous reading.
  {
    const withArrivingRate = [], withPreviousRate = [], holding = [];
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      const seconds = (b.sensorTime - a.sensorTime) / 1000;
      if (Math.hypot(a.velocity.x, a.velocity.y, a.velocity.z) < 5 || seconds <= 0 || seconds > 0.05) continue;
      withArrivingRate.push(angleDeg(lib.Q.turnByDeviceRate(a.orientation, b.velocity, seconds), b.orientation));
      withPreviousRate.push(angleDeg(lib.Q.turnByDeviceRate(a.orientation, a.velocity, seconds), b.orientation));
      holding.push(angleDeg(a.orientation, b.orientation));
    }
    const median = (v) => v.slice().sort((x, y) => x - y)[Math.floor(v.length / 2)];
    const correctness = median(withArrivingRate) / median(holding);
    const usefulness = median(withPreviousRate) / median(holding);
    report(
      "gyroscope axes match the orientation on a real phone (arriving rate: <= 15% of holding error)",
      correctness <= 0.15,
      `${(100 * correctness).toFixed(0)}% over ${holding.length} moving readings`,
    );
    report(
      "prediction from the previous rate at least halves the freezing error",
      usefulness <= 0.5,
      `${(100 * usefulness).toFixed(0)}% of the error of freezing`,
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

/**
 * What the phone learns from real recordings: the noise floor must match the still phone's own
 * gyroscope noise and never come from hand tremor or aiming; the drawing delay must leave
 * fewer than 1% of frames without a newer reading.
 */
function runLearningReplay(lib, settings, stillCsv, handheldCsv, { quiet = false } = {}) {
  const failed = [];
  const report = (name, ok, detail) => {
    if (!ok) failed.push(name);
    if (!quiet) console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${detail})`);
  };
  // The still recording is quiet except for 5 s of vibration from 55 s (the table was touched),
  // so the noise floor is judged on the quiet part.
  const quietPart = [5, 54];
  const still = loadRecording(stillCsv);
  const stillFrames = replay(lib, settings, still, 5);
  const quietFrames = stillFrames.filter((f) => f.time >= quietPart[0] * 1000 && f.time < quietPart[1] * 1000);
  const learned = quietFrames[quietFrames.length - 1].floor;
  const below = (100 * quietFrames.filter((f) => f.speedSignal <= f.floor).length) / quietFrames.length;
  report(
    "still on a table: learned noise floor is above the filter's speed signal in >= 99% of quiet frames",
    below >= 99,
    `learned ${learned.toFixed(3)} deg/s, signal below it in ${below.toFixed(1)}% of frames`,
  );
  const truth = learned;

  const handheld = replay(lib, settings, loadRecording(handheldCsv), 5);
  const highest = Math.max(...handheld.map((f) => f.floor));
  report(
    "hand-held: the floor never comes from tremor or aiming (stays within 1.5x of the table value)",
    highest <= 1.5 * truth,
    `highest floor ${highest.toFixed(3)} deg/s`,
  );
  for (const [name, frames] of [["still", stillFrames], ["hand-held", handheld]]) {
    const settled = frames.slice(180);
    const misses = (100 * settled.filter((f) => f.outOfReadings).length) / settled.length;
    const delays = settled.map((f) => f.delay);
    report(
      `${name}: learned drawing delay leaves < 1% of frames without a newer reading`,
      misses < 1,
      `${misses.toFixed(2)}% of frames, delay ${Math.min(...delays).toFixed(1)} to ${Math.max(...delays).toFixed(1)} ms`,
    );
  }
  return failed;
}

module.exports = { runLearningReplay, runMovingReplay, runStillReplay, shakeDeg };
