// Checks the magnetic declination code (WMM2025) against NOAA's official test values.
// Usage: node scripts/sensor-tests/run.js

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { runGeomagneticTests } = require("./geomagnetic");

const here = path.dirname(require.resolve("./geomagnetic"));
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
    path.join(sensors, "math/geomagnetic.ts"),
  ],
  { stdio: "inherit" },
);
if (compiled.status !== 0) process.exit(compiled.status ?? 1);

const Geo = require(path.join(outDir, "math/geomagnetic.js"));

console.log("== Magnetic declination (WMM2025)");
const failed = runGeomagneticTests({ Geo }, path.join(here, "fixtures/wmm2025-test-values.txt"));
fs.rmSync(outDir, { recursive: true, force: true });

console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
process.exitCode = failed.length === 0 ? 0 : 1;
