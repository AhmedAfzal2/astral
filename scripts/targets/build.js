/* global __dirname */
// Builds the rows of the targets table from OpenNGC (data/openngc), our own objects that OpenNGC
// lacks (data/targets/extras.csv) and our own names file (data/targets/names.csv), and writes
// them as a migration.
// Usage: node scripts/targets/build.js supabase/migrations/<timestamp>_targets_data.sql

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../..");
const OPENNGC_VERSION = "v20260501";

// From data/openngc/NGC_guide.txt.
const TYPE_LABELS = {
  "*": "Star",
  "**": "Double star",
  "*Ass": "Association of stars",
  OCl: "Open cluster",
  GCl: "Globular cluster",
  "Cl+N": "Star cluster and nebula",
  G: "Galaxy",
  GPair: "Galaxy pair",
  GTrpl: "Galaxy triplet",
  GGroup: "Group of galaxies",
  PN: "Planetary nebula",
  HII: "HII region",
  DrkN: "Dark nebula",
  EmN: "Emission nebula",
  Neb: "Nebula",
  RfN: "Reflection nebula",
  SNR: "Supernova remnant",
  Nova: "Nova",
  Other: "Other",
};
// Types used only by data/targets/extras.csv. The category column files them under "other".
const EXTRA_TYPE_LABELS = {
  MWay: "Milky Way region",
};
const DUPLICATE = "Dup";
const NONEXISTENT = "NonEx";

// Full catalogue names, so "Barnard 33" finds B 33 as well as "B33".
const FULL_CATALOGUE_NAMES = { M: ["Messier"], C: ["Caldwell"], B: ["Barnard"], Mel: ["Melotte"], Cl: ["Collinder", "Cr"] };

// Splits one line on ";". A field in double quotes may contain ";", and "" stands for a quote.
function splitLine(line, where) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === "") {
      quoted = true;
    } else if (char === ";") {
      cells.push(cell);
      cell = "";
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error(`${where}: unclosed quote`);
  cells.push(cell);
  return cells;
}

function readTable(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line.length > 0);
  const header = splitLine(lines[0], `${path.basename(file)} line 1`);
  return lines.slice(1).map((line, index) => {
    const cells = splitLine(line, `${path.basename(file)} line ${index + 2}`);
    if (cells.length !== header.length) {
      throw new Error(`${path.basename(file)} line ${index + 2}: expected ${header.length} fields, found ${cells.length}`);
    }
    return Object.fromEntries(header.map((name, i) => [name, cells[i].trim()]));
  });
}

function splitName(name) {
  const match = /^([A-Za-z]+)(\d+)(.*)$/.exec(name);
  if (!match) throw new Error(`Unexpected object name: ${name}`);
  return { catalogue: match[1], number: Number(match[2]), digits: match[2], suffix: match[3] };
}

function designationOf(name) {
  const { catalogue, number, suffix } = splitName(name);
  return `${catalogue} ${number}${suffix}`;
}

// A cross reference like "2239", "0843" or "1234 NED01" in the NGC or IC column.
function crossReference(catalogue, value) {
  const match = /^(\d+)(.*)$/.exec(value);
  if (!match) throw new Error(`Unexpected ${catalogue} cross reference: ${value}`);
  return {
    id: `${catalogue}${match[1].padStart(4, "0")}${match[2]}`,
    designation: `${catalogue} ${Number(match[1])}${match[2]}`,
  };
}

function parseRa(value, id) {
  const match = /^(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(value);
  if (!match) throw new Error(`${id}: unexpected RA "${value}"`);
  const [h, m, s] = match.slice(1).map(Number);
  if (h > 23 || m > 59 || s >= 60) throw new Error(`${id}: RA out of range "${value}"`);
  return (h + m / 60 + s / 3600) * 15;
}

function parseDec(value, id) {
  const match = /^([+-])(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(value);
  if (!match) throw new Error(`${id}: unexpected Dec "${value}"`);
  const [d, m, s] = match.slice(2).map(Number);
  const degrees = d + m / 60 + s / 3600;
  if (degrees > 90 || m > 59 || s >= 60) throw new Error(`${id}: Dec out of range "${value}"`);
  return match[1] === "-" ? -degrees : degrees;
}

function parseNumber(value, id, field) {
  if (value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${id}: ${field} is not a number "${value}"`);
  return number;
}

function parseCatalogueNumber(value, id, field) {
  if (value === "") return null;
  if (!/^\d+$/.test(value)) throw new Error(`${id}: unexpected ${field} "${value}"`);
  return Number(value);
}

function listOf(value) {
  return value === "" ? [] : value.split(",").map((item) => item.trim()).filter(Boolean);
}

function addCatalogueAliases(aliases, catalogue, number) {
  aliases.add(`${catalogue} ${number}`);
  for (const full of FULL_CATALOGUE_NAMES[catalogue] ?? []) aliases.add(`${full} ${number}`);
}

function sameText(a, b) {
  return a.toLowerCase() === b.toLowerCase();
}

function buildTargets() {
  const rows = [
    ...readTable(path.join(root, "data/openngc/NGC.csv")),
    ...readTable(path.join(root, "data/openngc/addendum.csv")),
  ];

  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.Name)) throw new Error(`Object listed twice: ${row.Name}`);
    seen.add(row.Name);
    if (row.Type !== DUPLICATE && row.Type !== NONEXISTENT && !(row.Type in TYPE_LABELS)) {
      throw new Error(`${row.Name}: unknown type "${row.Type}"`);
    }
  }

  const targets = new Map();
  for (const row of rows) {
    if (row.Type === DUPLICATE || row.Type === NONEXISTENT) continue;
    const id = row.Name;
    const name = splitName(id);
    const aliases = new Set();

    const messier = parseCatalogueNumber(row.M, id, "Messier number");
    if (messier !== null) addCatalogueAliases(aliases, "M", messier);

    let caldwell = name.catalogue === "C" ? name.number : null;
    for (const identifier of listOf(row.Identifiers)) {
      const match = /^C (\d{1,3})$/.exec(identifier);
      if (match) {
        if (caldwell !== null && caldwell !== Number(match[1])) throw new Error(`${id}: two Caldwell numbers`);
        caldwell = Number(match[1]);
      } else {
        aliases.add(identifier);
      }
    }
    if (caldwell !== null) addCatalogueAliases(aliases, "C", caldwell);
    if (name.catalogue in FULL_CATALOGUE_NAMES && name.catalogue !== "C" && name.catalogue !== "M") {
      addCatalogueAliases(aliases, name.catalogue, name.number);
    }
    if (row.NGC) aliases.add(crossReference("NGC", row.NGC).designation);
    if (row.IC) aliases.add(crossReference("IC", row.IC).designation);

    const vMag = parseNumber(row["V-Mag"], id, "V-Mag");
    const bMag = parseNumber(row["B-Mag"], id, "B-Mag");
    const designation = designationOf(id);
    aliases.delete(designation);

    targets.set(id, {
      id,
      designation,
      type: row.Type,
      type_label: TYPE_LABELS[row.Type],
      ra_deg: Number(parseRa(row.RA, id).toFixed(7)),
      dec_deg: Number(parseDec(row.Dec, id).toFixed(7)),
      constellation: row.Const || null,
      magnitude: vMag ?? bMag,
      magnitude_band: vMag !== null ? "V" : bMag !== null ? "B" : null,
      major_axis_arcmin: parseNumber(row.MajAx, id, "MajAx"),
      minor_axis_arcmin: parseNumber(row.MinAx, id, "MinAx"),
      messier,
      caldwell,
      common_names: listOf(row["Common names"]),
      aliases,
    });
  }

  // Duplicates become extra names of the object they duplicate.
  let duplicates = 0;
  let nonexistent = 0;
  for (const row of rows) {
    if (row.Type === NONEXISTENT) nonexistent += 1;
    if (row.Type !== DUPLICATE) continue;
    duplicates += 1;
    let master;
    if (row.NGC) master = targets.get(crossReference("NGC", row.NGC).id);
    else if (row.IC) master = targets.get(crossReference("IC", row.IC).id);
    else if (row.M) {
      const number = parseCatalogueNumber(row.M, row.Name, "Messier number");
      master = [...targets.values()].find((target) => target.messier === number);
    }
    if (!master) throw new Error(`${row.Name}: duplicate of an object that is not in the catalogue`);
    master.aliases.add(designationOf(row.Name));
    const own = splitName(row.Name);
    if (own.catalogue in FULL_CATALOGUE_NAMES) addCatalogueAliases(master.aliases, own.catalogue, own.number);
    for (const commonName of listOf(row["Common names"])) {
      if (!master.common_names.some((existing) => sameText(existing, commonName))) master.common_names.push(commonName);
    }
  }

  // Our own objects that OpenNGC lacks, such as Barnard's Loop and the Milky Way core.
  const extras = readTable(path.join(root, "data/targets/extras.csv"));
  for (const extra of extras) {
    const id = extra.id;
    if (targets.has(id)) throw new Error(`extras.csv: ${id} is already in the catalogue`);
    if (!extra.source) throw new Error(`extras.csv: ${id} cites no source`);
    const typeLabel = TYPE_LABELS[extra.type] ?? EXTRA_TYPE_LABELS[extra.type];
    if (!typeLabel) throw new Error(`extras.csv: ${id} has unknown type "${extra.type}"`);
    const ra = parseNumber(extra.ra_deg, id, "ra_deg");
    const dec = parseNumber(extra.dec_deg, id, "dec_deg");
    if (ra === null || ra < 0 || ra >= 360) throw new Error(`extras.csv: ${id} RA out of range`);
    if (dec === null || dec < -90 || dec > 90) throw new Error(`extras.csv: ${id} Dec out of range`);
    const commonNames = listOf(extra.common_names);
    const aliases = new Set(listOf(extra.aliases));
    aliases.delete(extra.designation);
    targets.set(id, {
      id,
      designation: extra.designation,
      type: extra.type,
      type_label: typeLabel,
      ra_deg: Number(ra.toFixed(7)),
      dec_deg: Number(dec.toFixed(7)),
      constellation: extra.constellation || null,
      magnitude: null,
      magnitude_band: null,
      major_axis_arcmin: parseNumber(extra.major_axis_arcmin, id, "major_axis_arcmin"),
      minor_axis_arcmin: parseNumber(extra.minor_axis_arcmin, id, "minor_axis_arcmin"),
      messier: null,
      caldwell: null,
      common_names: commonNames,
      aliases,
    });
  }

  // Our additions and corrections. The first common name is the one to show.
  const changes = readTable(path.join(root, "data/targets/names.csv"));
  for (const change of changes) {
    const target = targets.get(change.id);
    if (!target) throw new Error(`names.csv: ${change.id} is not in the catalogue`);
    const index = target.common_names.findIndex((existing) => sameText(existing, change.name));
    if (change.action === "add") {
      if (index !== -1) throw new Error(`names.csv: ${change.id} already has the name "${change.name}"`);
      target.common_names.push(change.name);
    } else if (change.action === "primary") {
      if (index === 0) throw new Error(`names.csv: "${change.name}" is already the first name of ${change.id}`);
      if (index !== -1) target.common_names.splice(index, 1);
      target.common_names.unshift(change.name);
    } else if (change.action === "remove") {
      if (index === -1) throw new Error(`names.csv: ${change.id} has no name "${change.name}" to remove`);
      target.common_names.splice(index, 1);
    } else {
      throw new Error(`names.csv: unknown action "${change.action}"`);
    }
  }

  const list = [...targets.values()].map((target) => ({
    ...target,
    aliases: [...target.aliases].filter((alias) => !target.common_names.some((name) => sameText(name, alias))),
  }));
  return { targets: list, duplicates, nonexistent, extras: extras.length, changes: changes.length };
}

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
  "aliases",
];

function sqlValue(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return value.length === 0 ? "'{}'::text[]" : `array[${value.map(sqlValue).join(", ")}]::text[]`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

// Loads the new rows into a temporary table, removes objects that are no longer in the catalogue
// (refused by the database if a post still points at one) and updates the rest in place.
function toSql(targets) {
  const columns = COLUMNS.join(", ");
  const header = [
    `-- Generated by scripts/targets/build.js from OpenNGC ${OPENNGC_VERSION}, data/targets/extras.csv and data/targets/names.csv.`,
    "-- Do not edit by hand: change the data and generate a new migration.",
    "",
    "create temporary table new_targets on commit drop as",
    `  select ${columns} from public.targets with no data;`,
    "",
  ];
  const chunks = [];
  for (let start = 0; start < targets.length; start += 500) {
    const rows = targets
      .slice(start, start + 500)
      .map((target) => `  (${COLUMNS.map((column) => sqlValue(target[column])).join(", ")})`);
    chunks.push(`insert into new_targets (${columns}) values\n${rows.join(",\n")};\n`);
  }
  const footer = [
    "delete from public.targets t where not exists (select 1 from new_targets n where n.id = t.id);",
    "",
    `insert into public.targets (${columns})`,
    `select ${columns} from new_targets`,
    "on conflict (id) do update set",
    COLUMNS.filter((column) => column !== "id")
      .map((column) => `  ${column} = excluded.${column}`)
      .join(",\n") + ";",
    "",
  ];
  return header.join("\n") + chunks.join("\n") + "\n" + footer.join("\n");
}

module.exports = { buildTargets, readTable };

if (require.main === module) {
  const output = process.argv[2];
  if (!output) {
    console.error("Usage: node scripts/targets/build.js <output.sql>");
    process.exit(1);
  }
  const { targets, duplicates, nonexistent, extras, changes } = buildTargets();
  fs.writeFileSync(path.resolve(output), toSql(targets));
  console.log(`${targets.length} targets written to ${output}`);
  console.log(`${duplicates} duplicates folded into their objects, ${nonexistent} nonexistent objects left out, ${extras} of our own objects added, ${changes} name changes applied`);
}
