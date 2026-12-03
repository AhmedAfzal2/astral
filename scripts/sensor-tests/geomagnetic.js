// Checks sensors/math/geomagnetic.ts against NOAA's official WMM2025 test values.

const fs = require("fs");

function runGeomagneticTests({ Geo }, testValuesPath, { quiet = false } = {}) {
  const failed = [];
  const report = (name, ok, detail) => {
    if (!ok) failed.push(name);
    if (!quiet) console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${detail})`);
  };

  // Fields: decimal year, height (km), latitude, longitude, declination (deg), ...
  const points = fs
    .readFileSync(testValuesPath, "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => line.trim().split(/\s+/).map(Number));
  const dateOf = (year) => {
    const whole = Math.floor(year);
    const start = Date.UTC(whole, 0, 1), end = Date.UTC(whole + 1, 0, 1);
    return new Date(start + (year - whole) * (end - start));
  };
  let worst = 0;
  for (const [year, heightKm, latitude, longitude, expected] of points) {
    const actual = Geo.magneticDeclination(latitude, longitude, heightKm * 1000, dateOf(year));
    worst = Math.max(worst, actual === null ? Infinity : Math.abs(actual - expected));
  }
  report(`WMM2025: all ${points.length} NOAA test points (target within 0.01 deg)`, points.length === 100 && worst <= 0.01, `worst difference ${worst.toFixed(4)} deg`);

  const here = Geo.magneticDeclination(33.5108, 73.0842, 500, new Date(Date.UTC(2026, 11, 3)));
  // Android showed 2.89 deg here; its built-in model is an older edition, so a small gap is expected.
  report("Islamabad today is close to Android's own value (2.89 deg, within 0.2)", here !== null && Math.abs(here - 2.89) <= 0.2, `${here?.toFixed(3)} deg`);

  const before = Geo.magneticDeclination(33.5, 73, 0, new Date(Date.UTC(2024, 11, 31)));
  const after = Geo.magneticDeclination(33.5, 73, 0, new Date(Date.UTC(2030, 0, 1)));
  report("outside 2025 to 2030: no answer instead of a wrong one", before === null && after === null, `${before}, ${after}`);
  return failed;
}

module.exports = { runGeomagneticTests };
