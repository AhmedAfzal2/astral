// Tests the sky mapping used by plate solving (supabase/functions/plate-solve/wcs.ts) against a
// real Astrometry.net result: job 12000000, a public photo near the Running Man Nebula. The
// fixtures are that job's WCS file, calibration and annotations, downloaded from
// nova.astrometry.net. Steersman's answers (steersman.ts) are tested with the ones it gave for two
// public Wikimedia Commons photos: Antares (with lens distortion) and the Pleiades, mirrored.
// Usage: node scripts/plate-solve-tests/run.js

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { buildTargets } = require("../targets/build");

const here = path.dirname(require.resolve("./run"));
const root = path.resolve(here, "../..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "astral-plate-solve-tests-"));
const compiled = spawnSync(
  process.execPath,
  [
    require.resolve("typescript/bin/tsc", { paths: [root] }),
    "--ignoreConfig",
    "--outDir", outDir,
    "--module", "commonjs",
    "--target", "es2020",
    "--strict",
    "--skipLibCheck",
    "--rewriteRelativeImportExtensions",
    path.join(root, "supabase/functions/plate-solve/wcs.ts"),
    path.join(root, "supabase/functions/plate-solve/steersman.ts"),
  ],
  { stdio: "inherit" },
);
if (compiled.status !== 0) process.exit(compiled.status ?? 1);
const w = require(path.join(outDir, "wcs.js"));
const steersman = require(path.join(outDir, "steersman.js"));
fs.rmSync(outDir, { recursive: true, force: true });

let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? `: ${detail}` : ""}`);
  if (!ok) failures += 1;
}
const fixture = (name) => path.join(here, "fixtures", name);

const header = w.parseFitsHeader(fs.readFileSync(fixture("job-12000000.wcs"), "latin1"));
check("reads text values", header.CTYPE1 === "RA---TAN-SIP", String(header.CTYPE1));
check("reads numbers", header.CRVAL1 === 83.870765532 && header.IMAGEW === 6224);
check("reads true and false", header.SIMPLE === true);

const wcs = w.wcsFromHeader(header);
check("reads the SIP distortion terms", wcs.a.length === 3 && wcs.ap.length > 0 && wcs.bp.length > 0);

const reference = w.pixelToSky(wcs, wcs.crpix1, wcs.crpix2);
check(
  "the reference pixel maps to the reference sky position",
  Math.abs(reference.raDeg - wcs.crval1) < 1e-9 && Math.abs(reference.decDeg - wcs.crval2) < 1e-9,
);

const calibration = JSON.parse(fs.readFileSync(fixture("job-12000000-calibration.json"), "utf8"));
const centre = w.pixelToSky(wcs, (wcs.imageWidth + 1) / 2, (wcs.imageHeight + 1) / 2);
const arcsec = (a, b) => Math.abs(a - b) * 3600;
check(
  "the image centre matches Astrometry.net's calibration within 2 pixels",
  arcsec((centre.raDeg - calibration.ra) * Math.cos((calibration.dec * Math.PI) / 180), 0) < 2 * calibration.pixscale &&
    arcsec(centre.decDeg, calibration.dec) < 2 * calibration.pixscale,
);

let worstRoundTrip = 0;
for (const [x, y] of [[1, 1], [6224, 1], [1, 4168], [6224, 4168], [3112, 2084], [500, 3500]]) {
  const sky = w.pixelToSky(wcs, x, y);
  const back = w.skyToPixel(wcs, sky.raDeg, sky.decDeg);
  worstRoundTrip = Math.max(worstRoundTrip, Math.hypot(back.x - x, back.y - y));
}
check("pixel to sky and back lands within 0.1 pixel", worstRoundTrip < 0.1, worstRoundTrip.toFixed(4));

const catalogue = Object.fromEntries(buildTargets().targets.map((t) => [t.designation, t]));
const annotations = JSON.parse(fs.readFileSync(fixture("job-12000000-annotations.json"), "utf8")).annotations.filter(
  (a) => a.type === "ngc",
);
check("the fixture labels four NGC objects", annotations.length === 4, String(annotations.length));
for (const annotation of annotations) {
  const target = catalogue[annotation.names[0]];
  const position = target && w.skyToPixel(wcs, target.ra_deg, target.dec_deg);
  const off = position ? Math.hypot(position.x - annotation.pixelx, position.y - annotation.pixely) : Infinity;
  check(`${annotation.names[0]} lands within 1 pixel of where Astrometry.net puts it`, off < 1, off.toFixed(3));
  check(`${annotation.names[0]} is in the frame`, Boolean(position) && w.isInFrame(wcs, position));
}

const m42 = catalogue["NGC 1976"];
const m42Position = w.skyToPixel(wcs, m42.ra_deg, m42.dec_deg);
check("M42, just past the edge, is not in the frame", m42Position !== null && !w.isInFrame(wcs, m42Position));
check("the opposite side of the sky is behind the projection", w.skyToPixel(wcs, (wcs.crval1 + 180) % 360, -wcs.crval2) === null);

const tan = {
  crval1: 359.9, crval2: 0, crpix1: 50.5, crpix2: 50.5,
  cd1_1: -0.01, cd1_2: 0, cd2_1: 0, cd2_2: 0.01,
  imageWidth: 100, imageHeight: 100, ap: [], bp: [], a: [], b: [],
};
const across = w.skyToPixel(tan, 0.1, 0);
const expectedX = 50.5 - (Math.tan((0.2 * Math.PI) / 180) * 180) / Math.PI / 0.01;
check(
  "a photo across RA 0h maps RA 0.1 to the right place",
  Math.abs(across.x - expectedX) < 1e-9 && Math.abs(across.y - 50.5) < 1e-9,
  `${JSON.stringify(across)}, expected x ${expectedX}`,
);
check("pixel to sky gives RA between 0 and 360", w.pixelToSky(tan, 30.5, 50.5).raDeg < 1);
check("the frame edges are inside, beyond them outside", w.isInFrame(tan, { x: 0.5, y: 100.5 }) && !w.isInFrame(tan, { x: 0.49, y: 50 }));

let refused = false;
try {
  w.wcsFromHeader({ ...header, CTYPE1: "RA---SIN", CTYPE2: "DEC--SIN" });
} catch {
  refused = true;
}
check("other projections are refused", refused);

for (const name of ["antares", "pleiades-mirrored"]) {
  const reply = JSON.parse(fs.readFileSync(fixture(`steersman-${name}.json`), "utf8"));
  const { wcs: mapping, calibration: position } = steersman.readSolved(reply);
  const { width, height } = reply.solution;

  // The outline has the same number of points on each side, clockwise from the top left corner.
  const outline = reply.sky_footprint.boundary;
  const side = (outline.length - 1) / 4;
  let worst = 0;
  outline.forEach(([ra, dec], i) => {
    const along = (i % side) / side;
    const [x, y] = [
      [width * along, 0],
      [width, height * along],
      [width * (1 - along), height],
      [0, height * (1 - along)],
    ][Math.floor(i / side) % 4];
    const pixel = w.skyToPixel(mapping, ra, dec);
    worst = Math.max(worst, Math.hypot(pixel.x - 0.5 - x, pixel.y - 0.5 - y));
  });
  check(`Steersman ${name}: the whole image outline lands within 0.01 pixel`, worst < 0.01, worst.toFixed(4));

  const target = catalogue[name === "antares" ? "NGC 6121" : "Mel 22"];
  const separation = Math.hypot((target.ra_deg - position.ra) * Math.cos(position.dec * (Math.PI / 180)), target.dec_deg - position.dec);
  check(`Steersman ${name}: ${target.designation} is in the frame and the search radius`,
    separation < position.radius && w.isInFrame(mapping, w.skyToPixel(mapping, target.ra_deg, target.dec_deg)));

  const changed = structuredClone(reply);
  changed.solution.roll_deg += 5;
  let rejected = false;
  try {
    steersman.readSolved(changed);
  } catch {
    rejected = true;
  }
  check(`Steersman ${name}: an answer that does not fit its outline is refused`, rejected);
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
