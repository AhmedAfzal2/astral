// Runs the smoothing tests against the real code and the settings in sensors/config.ts.
// Usage: node scripts/sensor-tests/run.js [settings overrides as JSON]

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { runReplay } = require("./replay");
const { runSimulationTests } = require("./simulation");

const here = path.dirname(require.resolve("./replay"));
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
  ],
  { stdio: "inherit" },
);
if (compiled.status !== 0) process.exit(compiled.status ?? 1);

const { SENSOR_CONFIG } = require(path.join(outDir, "config.js"));
const lib = {
  Q: require(path.join(outDir, "math/quaternion.js")),
  Sm: require(path.join(outDir, "math/smoothing.js")),
};
const settings = {
  ...SENSOR_CONFIG.smoothing,
  seed: 7,
  // Measured from fixtures/pixel7a-still-60s.csv: 0.035 deg RMS, 77% of it below 1 Hz.
  noise: 0.035,
  noiseCornerHz: 0.3,
  ...JSON.parse(process.argv[2] || "{}"),
};

console.log("settings:", JSON.stringify(settings), "\n");
const failed = runSimulationTests(lib, settings);
console.log("\n== Real recording (Pixel 7a lying still, 60 s)");
failed.push(...runReplay(lib, settings, path.join(here, "fixtures/pixel7a-still-60s.csv")));
fs.rmSync(outDir, { recursive: true, force: true });

console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
process.exitCode = failed.length === 0 ? 0 : 1;
