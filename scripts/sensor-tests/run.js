// Runs the smoothing tests against the real code and the settings in sensors/config.ts.
// Usage: node scripts/sensor-tests/run.js [settings overrides as JSON]

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { runGeomagneticTests } = require("./geomagnetic");
const { runLearningReplay, runMovingReplay, runStillReplay } = require("./replay");
const { runSimulationTests } = require("./simulation");

const here = path.dirname(require.resolve("./replay"));
const fixtures = path.join(here, "fixtures");
const root = path.resolve(here, "../..");
const sensors = path.join(root, "src/features/framing/sensors");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "astral-sensor-tests-"));

const compiled = spawnSync(
  process.execPath,
  [
    require.resolve("typescript/bin/tsc", { paths: [root] }),
    "--ignoreConfig",
    "--outDir", outDir,
    "--rootDir", sensors,
    "--module", "commonjs",
    "--target", "es2020",
    "--strict",
    "--skipLibCheck",
    path.join(sensors, "config.ts"),
    path.join(sensors, "math/smoothing.ts"),
    path.join(sensors, "math/smoothingPipeline.ts"),
    path.join(sensors, "math/geomagnetic.ts"),
  ],
  { stdio: "inherit" },
);
if (compiled.status !== 0) process.exit(compiled.status ?? 1);

const { SENSOR_CONFIG } = require(path.join(outDir, "config.js"));
const lib = {
  Q: require(path.join(outDir, "math/quaternion.js")),
  Sm: require(path.join(outDir, "math/smoothing.js")),
  P: require(path.join(outDir, "math/smoothingPipeline.js")),
  A: require(path.join(outDir, "math/adaptive.js")),
  Geo: require(path.join(outDir, "math/geomagnetic.js")),
};
const settings = {
  ...SENSOR_CONFIG.smoothing,
  seed: 7,
  // Measured from the still recordings: about 0.03 deg RMS, mostly below 1 Hz,
  // and a gyroscope reading of 0.09 deg/s on average (0.055 deg/s per axis).
  noise: 0.035,
  noiseCornerHz: 0.3,
  gyroNoise: 0.055,
  // Time between sensor samples delivered on Android with a 15 ms request (~60 per second).
  sensorPeriodMs: 16.5,
  // Readings reach JavaScript 5 ms plus up to this much after being measured (Pixel 7a).
  deliveryJitterMs: 6,
  ...JSON.parse(process.argv[2] || "{}"),
};

console.log("settings:", JSON.stringify(settings), "\n");
// Phases of the hand-held recording, in seconds from its start.
const handheldPhases = {
  handHeld: [[26, 45], [57, 68]],
  moving: [
    ["slow aim", [46, 57]],
    ["medium aim", [69, 73]],
    ["normal turn", [81, 85]],
    ["fast turns", [87, 91]],
  ],
};

const failed = runSimulationTests(lib, settings);
console.log("\n== Real recordings (Pixel 7a)");
failed.push(...runStillReplay(lib, settings, path.join(fixtures, "pixel7a-still-table-66s.csv")));
failed.push(...runMovingReplay(lib, settings, path.join(fixtures, "pixel7a-handheld-moves-112s.csv"), handheldPhases));
failed.push(
  ...runLearningReplay(lib, settings, path.join(fixtures, "pixel7a-still-table-66s.csv"), path.join(fixtures, "pixel7a-handheld-moves-112s.csv")),
);
console.log("\n== Magnetic declination (WMM2025)");
failed.push(...runGeomagneticTests(lib, path.join(fixtures, "wmm2025-test-values.txt")));
fs.rmSync(outDir, { recursive: true, force: true });

console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
process.exitCode = failed.length === 0 ? 0 : 1;
