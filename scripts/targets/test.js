/* global __dirname */
// Checks the target data built from OpenNGC, data/targets/extras.csv and data/targets/names.csv,
// without a database.
// Usage: node scripts/targets/test.js

const path = require("path");
const { buildTargets, readTable } = require("./build");

let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? `: ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const { targets, duplicates, nonexistent, extras } = buildTargets();
const byId = new Map(targets.map((target) => [target.id, target]));
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

check("13,371 OpenNGC objects after removing duplicates and nonexistent entries", targets.length - extras === 13371, String(targets.length - extras));
check("2 of our own objects added", extras === 2, String(extras));
check("652 duplicates folded in", duplicates === 652, String(duplicates));
check("10 nonexistent objects left out", nonexistent === 10, String(nonexistent));
check("ids are unique", byId.size === targets.length);
check(
  "every position is in range",
  targets.every((t) => t.ra_deg >= 0 && t.ra_deg < 360 && t.dec_deg >= -90 && t.dec_deg <= 90),
);
check("no duplicate or nonexistent types remain", targets.every((t) => t.type !== "Dup" && t.type !== "NonEx"));

const messier = new Map();
for (const target of targets) if (target.messier !== null) messier.set(target.messier, [...(messier.get(target.messier) ?? []), target.id]);
const missingMessier = [];
const repeatedMessier = [];
for (let n = 1; n <= 110; n += 1) {
  if (n === 102) continue;
  if (!messier.has(n)) missingMessier.push(n);
  else if (messier.get(n).length > 1) repeatedMessier.push(n);
}
check("every Messier object except M102 is present", missingMessier.length === 0, missingMessier.join(", "));
check("each Messier number belongs to one object", repeatedMessier.length === 0, repeatedMessier.join(", "));
check("M102 is a name of M101 (OpenNGC treats it as a duplicate)", byId.get("NGC5457").aliases.includes("M 102"));

const caldwell = new Set(targets.filter((t) => t.caldwell !== null).map((t) => t.caldwell));
const missingCaldwell = [];
for (let n = 1; n <= 109; n += 1) if (!caldwell.has(n)) missingCaldwell.push(n);
check("every Caldwell object is present", missingCaldwell.length === 0, missingCaldwell.join(", "));

const m31 = byId.get("NGC0224");
check("M31 is NGC 224", m31.messier === 31 && m31.designation === "NGC 224");
check("M31 position (00h42m44.35s +41d16m08.6s)", near(m31.ra_deg, 10.6847917, 1e-6) && near(m31.dec_deg, 41.2690556, 1e-6));
check("M31 is called the Andromeda Galaxy", m31.common_names.includes("Andromeda Galaxy"));
check("M31 has magnitude 3.44 (V)", m31.magnitude === 3.44 && m31.magnitude_band === "V");
const southern = byId.get("NGC0104");
check("47 Tuc has a negative declination", southern.dec_deg < -71 && southern.dec_deg > -73);

check("Flame Nebula is on NGC 2024", byId.get("NGC2024").common_names.includes("Flame Nebula"));
check("Flame Nebula is no longer on IC 434", !byId.get("IC0434").common_names.includes("Flame Nebula"));
check("Heart Nebula is IC 1805", byId.get("IC1805").common_names.includes("Heart Nebula"));
check("NGC 2244 is a name of NGC 2239", byId.get("NGC2239").aliases.includes("NGC 2244"));
check("Pleiades are M45 (Mel 22)", byId.get("Mel022").messier === 45 && byId.get("Mel022").common_names.includes("Pleiades"));
check("Horsehead is Barnard 33", byId.get("B033").aliases.includes("Barnard 33"));
check("Caldwell 20 is the North America Nebula", byId.get("NGC7000").caldwell === 20);
check("Collinder 399 is searchable both ways", ["Collinder 399", "Cr 399"].every((a) => byId.get("Cl399").aliases.includes(a)));
check("a name is never also listed as an alias", targets.every((t) => t.aliases.every((a) => !t.common_names.some((n) => n.toLowerCase() === a.toLowerCase()))));

const shown = (id) => byId.get(id).common_names[0];
check("M42 is shown as the Orion Nebula", shown("NGC1976") === "Orion Nebula");
check("M17 is shown as the Omega Nebula", shown("NGC6618") === "Omega Nebula");
check("IC 1318 is shown as the Gamma Cygni Nebula", shown("IC1318") === "Gamma Cygni Nebula");
check("47 Tuc is written out", shown("NGC0104") === "47 Tucanae");
check("IC 2602 is shown as the Southern Pleiades", shown("IC2602") === "Southern Pleiades");
const lowercase = targets.flatMap((t) => t.common_names.filter((n) => /^[a-z]/.test(n) && !/^(h|chi) Persei/.test(n) && n !== "h & chi Persei"));
check("names start with a capital letter (except h and chi Persei)", lowercase.length === 0, lowercase.join(", "));
check("Barnard's Loop is Sh2-276 in Orion", byId.get("Sh2-276")?.common_names[0] === "Barnard's Loop" && byId.get("Sh2-276").constellation === "Ori");
check("Barnard's Loop is searchable as Sharpless 276", byId.get("Sh2-276")?.aliases.includes("Sharpless 276"));
const core = byId.get("MWCore");
check("Milky Way core is near Sgr A* (17h45m40s -29d00m28s)", core && near(core.ra_deg, 266.417, 0.01) && near(core.dec_deg, -29.008, 0.01));
check("Milky Way core is shown by name", core?.common_names[0] === "Milky Way core");
const extraRows = readTable(path.join(__dirname, "../../data/targets/extras.csv"));
check("every extras.csv row cites a source", extraRows.every((row) => row.source !== ""));
const { buildOffline } = require("./build-offline");
const offline = buildOffline();
check("the Weather tab's offline list builds (403 targets, all in the catalogue)", offline.length === 403, String(offline.length));
const bundled = require("../../assets/catalogs/targets-offline.json");
check(
  "assets/catalogs/targets-offline.json is up to date (else run build-offline.js)",
  JSON.stringify(bundled.targets) === JSON.stringify(offline),
);
const changes = readTable(path.join(__dirname, "../../data/targets/names.csv"));
check("every names.csv row cites a source", changes.every((change) => change.source !== ""));

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
