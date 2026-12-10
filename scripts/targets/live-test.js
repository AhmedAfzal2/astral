/* global __dirname */
// Checks the targets table, search and nearby lookup on the live Supabase project, using the
// app's public key from .env.local (the same access the app has).
// Usage: node scripts/targets/live-test.js

const fs = require("fs");
const path = require("path");
const { buildTargets } = require("./build");

const root = path.resolve(__dirname, "../..");
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .map((line) => /^([A-Z_]+)=(.*)$/.exec(line.trim()))
    .filter(Boolean)
    .map((match) => [match[1], match[2]]),
);
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error(".env.local must set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function rpc(name, body) {
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}

let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? `: ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function expectFirst(query, id) {
  const { status, body } = await rpc("search_targets", { query });
  const first = Array.isArray(body) ? body[0]?.id : undefined;
  check(`"${query}" finds ${id} first`, status === 200 && first === id, `status ${status}, got ${first ?? JSON.stringify(body)}`);
}

const catalogue = buildTargets().targets;
const toVector = (ra, dec) => {
  const r = (ra * Math.PI) / 180;
  const d = (dec * Math.PI) / 180;
  return [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)];
};

// Compares the database's answer with the same search done here on the catalogue. Objects
// within a hair of the edge may fall either way because of rounding, so they are allowed both ways.
async function expectNear(label, ra, dec, radius) {
  const center = toVector(ra, dec);
  const distance = (t) => {
    const v = toVector(t.ra_deg, t.dec_deg);
    const dot = Math.min(1, Math.max(-1, v[0] * center[0] + v[1] * center[1] + v[2] * center[2]));
    return (Math.acos(dot) * 180) / Math.PI;
  };
  const inside = new Set(catalogue.filter((t) => distance(t) <= radius - 1e-6).map((t) => t.id));
  const edge = new Set(catalogue.filter((t) => Math.abs(distance(t) - radius) < 1e-6).map((t) => t.id));
  const { status, body } = await rpc("targets_near", { center_ra_deg: ra, center_dec_deg: dec, radius_deg: radius, max_results: 200 });
  const ids = Array.isArray(body) ? body.map((t) => t.id) : [];
  const missing = [...inside].filter((id) => !ids.includes(id));
  const extra = ids.filter((id) => !inside.has(id) && !edge.has(id));
  check(
    `${label}: returns exactly the ${inside.size} objects within ${radius} degrees`,
    status === 200 && inside.size + edge.size <= 200 && missing.length === 0 && extra.length === 0,
    `status ${status}, missing ${missing.join(", ") || "none"}, extra ${extra.join(", ") || "none"}`,
  );
  return body;
}

async function main() {
  const count = await fetch(`${url}/rest/v1/targets?select=id&limit=1`, { headers: { ...headers, Prefer: "count=exact" } });
  const total = Number(count.headers.get("content-range")?.split("/")[1]);
  check("the table holds 13,371 targets", total === 13371, String(total));

  await expectFirst("m31", "NGC0224");
  await expectFirst("M 31", "NGC0224");
  await expectFirst("Messier 31", "NGC0224");
  await expectFirst("NGC 224", "NGC0224");
  await expectFirst("ngc0224", "NGC0224");
  await expectFirst("andromeda galaxy", "NGC0224");
  await expectFirst("andromda", "NGC0224");
  await expectFirst("heart nebula", "IC1805");
  await expectFirst("thors helmet", "NGC2359");
  await expectFirst("Flame Nebula", "NGC2024");
  await expectFirst("ngc 2244", "NGC2239");
  await expectFirst("pleiades", "Mel022");
  await expectFirst("M45", "Mel022");
  await expectFirst("caldwell 20", "NGC7000");
  await expectFirst("C20", "NGC7000");
  await expectFirst("m102", "NGC5457");
  await expectFirst("horsehead", "B033");
  await expectFirst("47 tuc", "NGC0104");
  await expectFirst("orion nebula", "NGC1976");
  await expectFirst("butterfly nebula", "NGC6302");
  await expectFirst("horseshead", "B033");
  await expectFirst("orion", "NGC1976");
  await expectFirst("whirlpol", "NGC5194");

  const ids = async (query, maxResults = 8) => {
    const { body } = await rpc("search_targets", { query, max_results: maxResults });
    return Array.isArray(body) ? body.map((t) => t.id) : [];
  };
  const messier = await rpc("search_targets", { query: "m", max_results: 8 });
  check(
    'typing "m" lists M1 to M9 first',
    Array.isArray(messier.body) && messier.body.length === 8 && messier.body.every((t) => t.messier !== null && t.messier <= 9),
    JSON.stringify(Array.isArray(messier.body) ? messier.body.map((t) => t.messier) : messier.body),
  );
  await expectFirst("m2", "NGC7089");
  const m2 = await ids("m2", 50);
  check('"m2" also lists M20 to M29', ["NGC6514", "NGC6531", "NGC6656", "IC4715"].every((id) => m2.includes(id)), m2.join(", "));
  await expectFirst("ngc70", "NGC0070");
  check('"ngc70" also lists NGC 7000', (await ids("ngc70", 50)).includes("NGC7000"));
  check('"ngc0" finds NGC objects', (await ids("ngc0")).length > 0);
  const horse = await ids("horse");
  check('"horse" lists the Horsehead and Horseshoe nebulae', horse.includes("B033") && horse.includes("NGC6618"), horse.join(", "));
  await expectFirst("orio", "NGC1976");

  const flame = await rpc("search_targets", { query: "flame nebula" });
  check("IC 434 is no longer called the Flame Nebula", !flame.body.some((t) => t.id === "IC0434" && t.common_names.includes("Flame Nebula")));
  const nothing = await rpc("search_targets", { query: "   " });
  check("an empty search returns nothing", nothing.status === 200 && nothing.body.length === 0);
  const capped = await rpc("search_targets", { query: "galaxy", max_results: 1000 });
  check("search returns at most 50 results", capped.status === 200 && capped.body.length <= 50, String(capped.body.length));

  const orion = await expectNear("near M42", 83.8221, -5.3911, 1);
  const orionIds = Array.isArray(orion) ? orion.map((t) => t.id) : [];
  check("near M42: Orion Nebula is first", orionIds[0] === "NGC1976", orionIds.slice(0, 5).join(", "));
  check("near M42: Running Man and M43 are included", orionIds.includes("NGC1977") && orionIds.includes("NGC1982"));
  check("near M42: nearest first", orionIds.length > 0 && orion.every((t, i, all) => i === 0 || all[i - 1].distance_deg <= t.distance_deg));

  await expectNear("near the north celestial pole", 0, 90, 5);
  await expectNear("near the south celestial pole", 0, -90, 5);
  const wrap = await expectNear("near RA 359.9", 359.9, 0, 3);
  check(
    "near RA 359.9: finds objects on both sides of 0h",
    Array.isArray(wrap) && wrap.some((t) => t.ra_deg < 10) && wrap.some((t) => t.ra_deg > 350),
  );
  const tooWide = await rpc("targets_near", { center_ra_deg: 10, center_dec_deg: 10, radius_deg: 100 });
  check("a radius over 30 degrees is refused", tooWide.status === 400, String(tooWide.status));
  const badDec = await rpc("targets_near", { center_ra_deg: 10, center_dec_deg: 95, radius_deg: 1 });
  check("a declination over 90 is refused", badDec.status === 400, String(badDec.status));

  const insert = await fetch(`${url}/rest/v1/targets`, {
    method: "POST",
    headers,
    body: JSON.stringify({ id: "TEST1", designation: "Test", type: "G", type_label: "Galaxy", ra_deg: 1, dec_deg: 1 }),
  });
  check("the app cannot add targets", insert.status === 401 || insert.status === 403, String(insert.status));
  const update = await fetch(`${url}/rest/v1/targets?id=eq.NGC0224`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ designation: "Changed" }),
  });
  check("the app cannot change targets", update.status === 401 || update.status === 403, String(update.status));
  const remove = await fetch(`${url}/rest/v1/targets?id=eq.NGC0224`, { method: "DELETE", headers: { ...headers, Prefer: "return=representation" } });
  check("the app cannot delete targets", remove.status === 401 || remove.status === 403, String(remove.status));
  const still = await fetch(`${url}/rest/v1/targets?id=eq.NGC0224&select=designation`, { headers });
  check("M31 is unchanged afterwards", (await still.json())[0]?.designation === "NGC 224");

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
