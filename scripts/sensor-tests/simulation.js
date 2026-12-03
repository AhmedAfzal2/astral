// Simulation tests for sensors/math/smoothing.ts against the agreed targets.
// Simulates the phone: sensor every settings.sensorPeriodMs with timing jitter, 5 to 11 ms delivery delay
// to JavaScript, and drawing at 90 Hz.

const { shakeDeg } = require("./replay");

const D = Math.PI / 180;
const SCREEN_DP = 411; // Pixel 7a screen width
const FRAME_MS = 1000 / 90;
const MIN_DELIVERY_MS = 5; // fastest simulated delivery, which the clock sync adds as delay
// Step evenness is measured after the clock sync has found the fastest delivery (1 s).
const SETTLED_FRAMES = 90;

function runSimulationTests({ Q, Sm }, settings, { quiet = false } = {}) {
  const S = settings;
  const failed = [];
  const check = (name, ok, detail) => {
    if (!ok) failed.push(name);
    if (!quiet) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  };

  let seed = S.seed;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

  const axisAngle = (axis, angle) => {
    const n = Math.hypot(...axis);
    const s = Math.sin(angle / 2);
    return { w: Math.cos(angle / 2), x: (axis[0] / n) * s, y: (axis[1] / n) * s, z: (axis[2] / n) * s };
  };
  const multiply = (a, b) => ({
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  });
  // Level camera at azimuth/altitude, same convention as useRotationMatrix.
  const camera = (azDeg, altDeg) => {
    const sA = Math.sin(azDeg * D), cA = Math.cos(azDeg * D);
    const sL = Math.sin(altDeg * D), cL = Math.cos(altDeg * D);
    return Q.quaternionFromAxes({
      f: { east: cL * sA, north: cL * cA, up: sL },
      r: { east: cA, north: -sA, up: 0 },
      u: { east: -sL * sA, north: -sL * cA, up: cL },
    });
  };
  const forward = (q) => {
    const f = Q.axesFromQuaternion(q).f;
    return [f.east, f.north, f.up];
  };
  const angleDeg = (a, b) => Q.angleBetween(a, b) / D;
  const toDp = (deg, fov) => (deg * SCREEN_DP) / fov;

  // Sensor noise like the real recording: slow wobble (first-order, corner S.noiseCornerHz)
  // with S.noise degrees RMS of pointing error. The gyroscope reports the true rotation speed
  // plus noise of S.gyroNoise degrees/second per axis.
  function simulate({ truth, seconds, fov, noisy = false, useSensorTime = true, filter = true, gyro = true }) {
    const samples = [];
    const perAxis = (S.noise * D) / Math.SQRT2;
    const n = [gauss() * perAxis, gauss() * perAxis, gauss() * perAxis];
    for (let t = 0, previous = 0; t < seconds * 1000; previous = t) {
      t += S.sensorPeriodMs + (rnd() - 0.5) * 2;
      let q = truth(t);
      if (noisy) {
        const a = Math.exp((-2 * Math.PI * S.noiseCornerHz * (t - previous)) / 1000);
        for (let i = 0; i < 3; i++) n[i] = a * n[i] + Math.sqrt(1 - a * a) * perAxis * gauss();
        q = multiply(axisAngle(n, Math.hypot(...n)), q);
      }
      const trueSpeed = angleDeg(truth(t - 0.5), truth(t + 0.5)) * 1000;
      const speed = gyro ? Math.hypot(trueSpeed + gauss() * S.gyroNoise, gauss() * S.gyroNoise, gauss() * S.gyroNoise) : null;
      samples.push({ sensorTime: t, arrival: t + 5 + rnd() * 6 + 1000, q, speed });
    }
    const filterSettings = {
      minCutoff: Sm.minCutoffForFieldOfView(fov, S.cutoffPerDegree, S.maxStillCutoff),
      beta: S.beta,
      derivativeCutoff: S.derivativeCutoff,
      speedNoiseFloor: S.speedNoiseFloor,
      resetAfterMs: S.maxGapMs,
    };
    let history = [], sync = null, state = null, k = 0;
    const frames = [];
    for (let now = 1050; now < 1000 + seconds * 1000; now += FRAME_MS) {
      while (k < samples.length && samples[k].arrival <= now) {
        const s = samples[k++];
        let time = s.arrival;
        if (useSensorTime) {
          const synced = Sm.syncClock(sync, s.sensorTime, s.arrival, S.clockCreepMs);
          sync = synced.sync;
          time = synced.localTime;
        }
        history = Sm.addSample(history, { time, orientation: s.q, speed: s.speed }, S.historyLength);
      }
      const renderTime = now - S.interpolationDelayMs;
      const pose = Sm.poseAt(history, renderTime, S.maxGapMs);
      if (!pose) continue;
      state = filter ? Sm.oneEuroStep(state, pose, now, filterSettings, Sm.speedAt(history, renderTime)) : { orientation: pose };
      frames.push({ now, truthNow: truth(now - 1000), out: state.orientation });
    }
    return frames;
  }
  const stepsOf = (frames, from) => {
    const out = [];
    for (let i = Math.max(1, from); i < frames.length; i++) out.push(angleDeg(frames[i - 1].out, frames[i].out));
    return out;
  };
  const stepSpreadPercent = (steps) => {
    const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
    return Math.max(...steps.map((s) => Math.abs(s / mean - 1))) * 100;
  };
  const turn = (t) => camera((30 * t) / 1000, 30);

  if (!quiet) console.log("== Blending (fix 1)");
  {
    const a = camera(10, 20), b = camera(50, 40);
    const h = [{ time: 0, orientation: a, speed: null }, { time: 100, orientation: b, speed: null }];
    check("1 exact at sample times", angleDeg(Sm.poseAt(h, 0, 200), a) < 1e-9 && angleDeg(Sm.poseAt(h, 100, 200), b) < 1e-9);
    const mid = Sm.poseAt(h, 50, 200), half = angleDeg(a, b) / 2;
    check(
      "2 halfway is half the angle",
      Math.abs(angleDeg(a, mid) - half) < 1e-9 && Math.abs(angleDeg(mid, b) - half) < 1e-9,
      `${angleDeg(a, mid).toFixed(6)} vs ${half.toFixed(6)}`,
    );
    const c = camera(359, 0), e = camera(1, 0);
    const m = Sm.poseAt([{ time: 0, orientation: c, speed: null }, { time: 10, orientation: { w: -e.w, x: -e.x, y: -e.y, z: -e.z }, speed: null }], 5, 200);
    const f = forward(m);
    const az = (Math.atan2(f[0], f[1]) / D + 360) % 360;
    check("3 short way round (359 to 1 deg, written as -q)", Math.abs(((az + 180) % 360) - 180) < 1e-6, `midpoint az ${az.toFixed(6)}`);
  }
  {
    const spread = stepSpreadPercent(stepsOf(simulate({ truth: turn, seconds: 4, fov: 40, filter: false }), SETTLED_FRAMES));
    const onArrival = stepSpreadPercent(stepsOf(simulate({ truth: turn, seconds: 4, fov: 40, filter: false, useSensorTime: false }), SETTLED_FRAMES));
    check("4 even steps, 30 deg/s turn at 90 Hz (target <= 5%)", spread <= 5, `${spread.toFixed(2)}%, stamping on arrival instead: ${onArrival.toFixed(1)}%`);
    let worst = 0;
    for (const frame of simulate({ truth: turn, seconds: 2, fov: 40 })) {
      const { r, u, f } = Q.axesFromQuaternion(frame.out);
      for (const v of [r, u, f]) worst = Math.max(worst, Math.abs(Math.hypot(v.east, v.north, v.up) - 1));
      for (const [p, q] of [[r, u], [r, f], [u, f]]) worst = Math.max(worst, Math.abs(p.east * q.east + p.north * q.north + p.up * q.up));
    }
    check("5 always a valid rotation", worst < 1e-9, `worst ${worst.toExponential(1)}`);
  }
  {
    const a = camera(0, 0), b = camera(20, 0);
    check("6a one sample only: use it", angleDeg(Sm.poseAt([{ time: 5, orientation: a, speed: null }], 100, 200), a) < 1e-12);
    check("6b past newest: hold newest", angleDeg(Sm.poseAt([{ time: 0, orientation: a, speed: null }, { time: 10, orientation: b, speed: null }], 50, 200), b) < 1e-12);
    check("6c gap over 200 ms: jump, no slow sweep", angleDeg(Sm.poseAt([{ time: 0, orientation: a, speed: null }, { time: 500, orientation: b, speed: null }], 100, 200), b) < 1e-12);
    const h = Sm.addSample(Sm.addSample([], { time: 10, orientation: a, speed: null }, 8), { time: 5, orientation: b, speed: null }, 8);
    check("6d out-of-order sample ignored", h.length === 1 && h[0].time === 10);
    const plain = { minCutoff: 1, beta: 0, derivativeCutoff: 1, speedNoiseFloor: 0, resetAfterMs: 200 };
    const restarted = Sm.oneEuroStep(Sm.oneEuroStep(null, a, 0, plain), b, 1000, plain);
    check("6e filter restarts after a pause", angleDeg(restarted.orientation, b) < 1e-12);
  }
  {
    const spin = (t) => multiply(axisAngle([0, 0, 1], ((30 * t) / 1000) * D), camera(0, 89.9));
    const frames = simulate({ truth: spin, seconds: 4, fov: 40, filter: false });
    const spread = stepSpreadPercent(stepsOf(frames, SETTLED_FRAMES));
    let maxError = 0;
    for (const f of frames.slice(SETTLED_FRAMES)) {
      maxError = Math.max(maxError, angleDeg(f.out, spin(f.now - 1000 - S.interpolationDelayMs - MIN_DELIVERY_MS)));
    }
    check("7 straight up, spinning: even steps, follows exactly", spread <= 5 && maxError < 0.05, `steps ${spread.toFixed(2)}%, error ${maxError.toFixed(4)} deg`);
  }

  if (!quiet) console.log("\n== One Euro filter (fix 3) and both together");
  const shakeTarget = (fov) => (fov <= 1 ? 2 : 1);
  // Shake is measured like the Sensor Lab card: wobble within 2 s windows, readings 33 ms apart.
  const shakeDp = (frames, fov) => {
    const readings = [];
    for (let i = 180; i < frames.length; i += 3) readings.push(forward(frames[i].out));
    return toDp(shakeDeg(readings), fov);
  };
  for (const fov of [1, 5, 40]) {
    const still = camera(120, 35);
    const smoothed = shakeDp(simulate({ truth: () => still, seconds: 30, fov, noisy: true }), fov);
    const raw = shakeDp(simulate({ truth: () => still, seconds: 30, fov, noisy: true, filter: false }), fov);
    check(`8 shake, simulated sensor noise, ${fov} deg zoom (target <= ${shakeTarget(fov)} dp)`, smoothed <= shakeTarget(fov), `${smoothed.toFixed(2)} dp, unfiltered ${raw.toFixed(2)} dp`);
  }
  for (const fov of [1, 5, 40]) {
    const frames = simulate({ truth: turn, seconds: 4, fov }).slice(180);
    const lag = (Math.max(...frames.map((f) => angleDeg(f.out, f.truthNow))) / 30) * 1000;
    check(`9 lag in a 30 deg/s turn, ${fov} deg zoom (target <= 50 ms)`, lag <= 50, `${lag.toFixed(1)} ms`);
  }
  {
    const slow = (t) => camera((0.5 * t) / 1000, 30);
    const frames = simulate({ truth: slow, seconds: 20, fov: 1, noisy: true }).filter((f) => f.now > 11000);
    const lag = (frames.reduce((a, f) => a + angleDeg(f.out, f.truthNow), 0) / frames.length / 0.5) * 1000;
    check("9b slow aim, 0.5 deg/s at 1 deg zoom (target <= 200 ms lag)", lag <= 200, `${lag.toFixed(0)} ms`);
  }
  {
    const still = camera(120, 35);
    const frames = simulate({ truth: () => still, seconds: 30, fov: 5, noisy: true, gyro: false });
    const readings = [];
    for (let i = 180; i < frames.length; i += 3) readings.push(forward(frames[i].out));
    const shake = toDp(shakeDeg(readings), 5);
    const turnLag = (Math.max(...simulate({ truth: turn, seconds: 4, fov: 40, gyro: false }).slice(180).map((f) => angleDeg(f.out, f.truthNow))) / 30) * 1000;
    check("9c without a gyroscope: steadier than raw, follows a 30 deg/s turn within 50 ms", shake <= 2 && turnLag <= 50, `shake ${shake.toFixed(2)} dp at 5 deg zoom, lag ${turnLag.toFixed(1)} ms`);
  }
  for (const fov of [1, 5, 40]) {
    const stopAt = 2000;
    const truth = (t) => camera((30 * Math.min(t, stopAt)) / 1000, 30);
    const final = truth(stopAt), start = camera(0, 30);
    const frames = simulate({ truth, seconds: 4, fov });
    const after = frames.filter((f) => f.now - 1000 >= stopAt);
    const settled = after.find((f, i) => after.slice(i).every((g) => toDp(angleDeg(g.out, final), fov) <= 1));
    const settleMs = settled ? settled.now - 1000 - stopAt : Infinity;
    const progress = frames.map((f) => angleDeg(start, f.out));
    const overshoot = Math.max(0, Math.max(...progress) - angleDeg(start, final));
    let backwards = 0;
    for (let i = 1; i < progress.length; i++) backwards = Math.max(backwards, progress[i - 1] - progress[i]);
    check(`10 settle after stopping, ${fov} deg zoom (target <= 300 ms to within 1 dp)`, settleMs <= 300, `${settleMs.toFixed(0)} ms`);
    check(`10 no overshoot, ${fov} deg zoom`, overshoot < 1e-6 && backwards < 1e-6, `overshoot ${overshoot.toExponential(1)} deg`);
  }
  {
    const a = camera(80, 20), b = camera(90, 20);
    const frames = simulate({ truth: (t) => (t < 2000 ? a : b), seconds: 4, fov: 5 });
    const progress = frames.map((f) => angleDeg(a, f.out));
    let backwards = 0;
    for (let i = 1; i < progress.length; i++) backwards = Math.max(backwards, progress[i - 1] - progress[i]);
    check("11 sudden 10 deg jump: no overshoot, no going back", Math.max(...progress) <= 10 + 1e-6 && backwards < 1e-6, `max ${Math.max(...progress).toFixed(4)} deg`);
  }
  {
    const cutoffs = [0.5, 1, 2, 5, 10, 40, 90].map((f) => Sm.minCutoffForFieldOfView(f, S.cutoffPerDegree, S.maxStillCutoff));
    check("12 zoomed in never smooths less", cutoffs.every((v, i) => i === 0 || v >= cutoffs[i - 1]), cutoffs.map((v) => v.toFixed(2)).join(" <= "));
  }
  {
    const spread = stepSpreadPercent(stepsOf(simulate({ truth: turn, seconds: 4, fov: 5 }), 120));
    check("13 both together: even steps in a steady turn (target <= 5%)", spread <= 5, `${spread.toFixed(2)}%`);
  }

  return failed;
}

module.exports = { runSimulationTests };
