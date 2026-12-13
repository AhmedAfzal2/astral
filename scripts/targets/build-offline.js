/* global __dirname */
// Builds assets/catalogs/targets-offline.json: the targets the Weather tab ships inside the app,
// so "Best targets tonight" and target search work with no signal. They are a copy of rows of
// the targets table (same ids, fields and names, from the same build), limited to the objects
// listed in data/targets/offline.csv (about 400 well-known imaging targets).
// Usage: node scripts/targets/build-offline.js
// Run it again whenever OpenNGC, extras.csv, names.csv or offline.csv change.

const fs = require("fs");
const path = require("path");
const { buildTargets, readTable } = require("./build");

const root = path.resolve(__dirname, "../..");
const OUTPUT = path.join(root, "assets/catalogs/targets-offline.json");

// The columns the app reads (the same as TARGET_COLUMNS in src/shared/targets/targetsApi.ts).
const COLUMNS = [
  "id",
  "designation",
  "type",
  "type_label",
  "ra_deg",
  "dec_deg",
  "constellation",
  "magnitude",
  "magnitude_band",
  "major_axis_arcmin",
  "minor_axis_arcmin",
  "messier",
  "caldwell",
  "common_names",
];

// Aliases worth searching offline. Survey numbers (2MASX, IRAS, SDSS...) are left out to keep
// the file small; the online search still finds them.
const USEFUL_ALIAS = /^(M|Messier|NGC|IC|C|Caldwell|B|Barnard|Mel|Melotte|Cl|Cr|Collinder|Sh 2|Sharpless|UGC|PGC|ESO) ?\d/;

function buildOffline() {
  const { targets } = buildTargets();
  const byId = new Map(targets.map((target) => [target.id, target]));
  const wanted = readTable(path.join(root, "data/targets/offline.csv"));
  const seen = new Set();
  return wanted.map((row) => {
    const target = byId.get(row.id);
    if (!target) throw new Error(`offline.csv: ${row.id} is not in the catalogue`);
    if (seen.has(row.id)) throw new Error(`offline.csv: ${row.id} is listed twice`);
    seen.add(row.id);
    const copy = Object.fromEntries(COLUMNS.map((column) => [column, target[column]]));
    copy.aliases = target.aliases.filter((alias) => USEFUL_ALIAS.test(alias) || /^[A-Z][a-z]/.test(alias));
    return copy;
  });
}

module.exports = { buildOffline };

if (require.main === module) {
  const targets = buildOffline();
  const file = {
    source: "OpenNGC v20260501 (CC-BY-SA-4.0) with data/targets/extras.csv and names.csv, via scripts/targets/build.js",
    count: targets.length,
    targets,
  };
  fs.writeFileSync(OUTPUT, JSON.stringify(file) + "\n");
  console.log(`${targets.length} targets written to ${path.relative(root, OUTPUT)} (${Math.round(fs.statSync(OUTPUT).size / 1024)} KB)`);
}
