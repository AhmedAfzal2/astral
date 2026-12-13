// Tests the new-post form rules, the feed's formatting (src/features/community/posts) and the
// target page's formatting (src/shared/targets).
// Usage: node scripts/posts-tests/run.js

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.resolve(path.dirname(require.resolve("./run")), "../..");
const posts = path.join(root, "src/features/community/posts");
const targets = path.join(root, "src/shared/targets");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "astral-posts-tests-"));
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
    path.join(posts, "validation.ts"),
    path.join(posts, "format.ts"),
    path.join(targets, "format.ts"),
    path.join(targets, "constellations.ts"),
  ],
  { stdio: "inherit" },
);
if (compiled.status !== 0) process.exit(compiled.status ?? 1);
const v = require(path.join(outDir, "features/community/posts/validation.js"));
const f = require(path.join(outDir, "features/community/posts/format.js"));
const tf = require(path.join(outDir, "shared/targets/format.js"));
const c = require(path.join(outDir, "shared/targets/constellations.js"));
const { buildTargets } = require("../targets/build");
fs.rmSync(outDir, { recursive: true, force: true });

let failures = 0;
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`}`);
};

const TODAY = "2026-12-07";
const run = (changes) => v.validatePostForm({ ...v.EMPTY_POST_FORM, ...changes }, TODAY);
const errorKeys = (changes) => Object.keys(run(changes).errors).sort();

check("an empty form is valid (only the photo is required)", errorKeys({}), []);
check("empty fields are saved as nothing", run({}).details, {
  caption: null,
  telescope: null,
  camera: null,
  mount: null,
  filters: null,
  focal_length_mm: null,
  sub_exposure_s: null,
  sub_count: null,
  captured_on: null,
});

const full = run({
  caption: "  First light!  ",
  telescope: "Redcat 51",
  camera: "ASI533MC",
  mount: "AM5",
  filters: "L-eXtreme",
  focalLength: "250",
  subExposure: "120",
  subCount: "60",
  capturedOn: "2026-12-01",
});
check("a full form is valid", Object.keys(full.errors), []);
check("text is trimmed", full.details.caption, "First light!");
check("numbers are read", [full.details.focal_length_mm, full.details.sub_exposure_s, full.details.sub_count], [250, 120, 60]);
check("the date is kept", full.details.captured_on, "2026-12-01");

check("a decimal comma is accepted", run({ subExposure: "2,5", subCount: "10" }).details.sub_exposure_s, 2.5);
check("a decimal point is accepted", run({ subExposure: "0.5", subCount: "10" }).details.sub_exposure_s, 0.5);
check("exposure without a count is refused", errorKeys({ subExposure: "120" }), ["subCount"]);
check("a count without an exposure is refused", errorKeys({ subCount: "60" }), ["subExposure"]);
check("a zero exposure is refused", errorKeys({ subExposure: "0", subCount: "1" }), ["subExposure"]);
check("an exposure over a day is refused", errorKeys({ subExposure: "86401", subCount: "1" }), ["subExposure"]);
check("a fractional count is refused", errorKeys({ subExposure: "60", subCount: "1.5" }), ["subCount"]);
check("a negative focal length is refused", errorKeys({ focalLength: "-200" }), ["focalLength"]);
check("a fractional focal length is refused", errorKeys({ focalLength: "200.5" }), ["focalLength"]);
check("text in a number field is refused", errorKeys({ focalLength: "200mm" }), ["focalLength"]);
check("a focal length over 100000 is refused", errorKeys({ focalLength: "100001" }), ["focalLength"]);

check("today is allowed", errorKeys({ capturedOn: TODAY }), []);
check("tomorrow is refused", errorKeys({ capturedOn: "2026-12-08" }), ["capturedOn"]);
check("30 February is refused", errorKeys({ capturedOn: "2026-02-30" }), ["capturedOn"]);
check("29 February of a leap year is allowed", errorKeys({ capturedOn: "2024-02-29" }), []);
check("another date format is refused", errorKeys({ capturedOn: "07/12/2026" }), ["capturedOn"]);
check("a year before 1900 is refused", errorKeys({ capturedOn: "1899-12-31" }), ["capturedOn"]);

check("a caption of 2000 characters is allowed", errorKeys({ caption: "a".repeat(2000) }), []);
check("a caption of 2001 characters is refused", errorKeys({ caption: "a".repeat(2001) }), ["caption"]);
check("equipment of 101 characters is refused", errorKeys({ camera: "a".repeat(101) }), ["camera"]);

check("local date pads month and day", v.localDate(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
check("seconds", v.formatDuration(45), "45s");
check("minutes", v.formatDuration(45 * 60), "45m");
check("hours and minutes", v.formatDuration(2.5 * 3600), "2h 30m");
check("whole hours", v.formatDuration(7200), "2h");
check("59m 59s rounds up to 1h", v.formatDuration(3599), "1h");
check("coordinates round to one decimal", [v.roundCoordinate(31.5204), v.roundCoordinate(-74.36)], [31.5, -74.4]);

check("date display", f.formatDate("2026-12-07"), "7 Dec 2026");
const now = Date.parse("2026-12-07T12:00:00Z");
check("posted just now", f.formatPostedAgo("2026-12-07T11:59:30Z", now), "just now");
check("posted minutes ago", f.formatPostedAgo("2026-12-07T11:55:00Z", now), "5m");
check("posted hours ago", f.formatPostedAgo("2026-12-07T09:00:00Z", now), "3h");
check("posted days ago", f.formatPostedAgo("2026-12-05T12:00:00Z", now), "2d");
check("location north east", f.formatLocation(31.5, 74.3), "31.5° N, 74.3° E");
check("location south west", f.formatLocation(-33.9, -70.7), "33.9° S, 70.7° W");

check("right ascension", tf.formatRa(83.8221), "05h 35m 17s");
check("right ascension rounding up to 24h wraps to 0h", tf.formatRa(359.99999), "00h 00m 00s");
check("southern declination", tf.formatDec(-5.3911), "−05° 23′ 28″");
check("northern declination", tf.formatDec(41.269), "+41° 16′ 08″");
check("a declination that rounds to zero has no minus sign", tf.formatDec(-0.00001), "+00° 00′ 00″");
check("size in arcminutes", tf.formatSize(45, 30), "45′ × 30′");
check("a degree or more in degrees", tf.formatSize(65, 60), "1.1° × 1°");
check("wide photo field in degrees", tf.formatSize(34.4066 * 60, 28.8458 * 60), "34.4° × 28.8°");
check("both axes use the larger one's unit", tf.formatSize(90, 20), "1.5° × 0.3°");
check("arcminutes when the larger axis is", tf.formatSize(2, 0.5), "2′ × 0.5′");
check("size with a decimal", tf.formatSize(8.5, 6.21), "8.5′ × 6.2′");
check("round object", tf.formatSize(7, 7), "7′");
check("small object in arcseconds", tf.formatSize(0.75, 0.5), "45″ × 30″");
check("unknown minor axis", tf.formatSize(12, null), "12′");
check("unknown size", tf.formatSize(null, null), null);
check("magnitude with band", tf.formatMagnitude(4, "V"), "4.0 (V)");
check("unknown magnitude", tf.formatMagnitude(null, null), null);
check("constellation name", c.constellationName("Mon"), "Monoceros");
check("Serpens halves", [c.constellationName("Se1"), c.constellationName("Se2")], ["Serpens Caput", "Serpens Cauda"]);
const catalogue = buildTargets();
const codes = [...new Set(catalogue.targets.map((t) => t.constellation).filter(Boolean))];
check("every constellation in the catalogue has a full name", codes.filter((code) => !Object.hasOwn(c.CONSTELLATION_NAMES, code)), []);
check("the list has the 88 constellations plus the two halves of Serpens", Object.keys(c.CONSTELLATION_NAMES).length, 90);

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
