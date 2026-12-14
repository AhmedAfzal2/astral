// Checks on the live Supabase project that posts, reactions and images are closed to anyone who is
// not signed in, using the app's public key from .env.local. Through the linked Supabase CLI it
// also reads the database's rules to check that signed-in users cannot set or change plate
// solving results, and that profile photos can only point into the user's own folder. Signed-in
// behaviour (posting, reading the feed, deleting only your own posts) is tested in the app.
// Usage: node scripts/posts-tests/live-test.js (after `npx supabase login` and `npx supabase link`)

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(path.dirname(require.resolve("./live-test")), "../..");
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
const headers = { apikey: key, Authorization: `Bearer ${key}` };

let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? `: ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function readOnlyQuery(sql) {
  const cli = require.resolve("supabase/dist/supabase.js", { paths: [root] });
  const result = spawnSync(process.execPath, [cli, "db", "query", "--remote", "--read-only", sql], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(`Supabase CLI query failed: ${result.stderr || result.stdout}`);
  return JSON.parse(result.stdout).rows;
}

const SOLVE_COLUMNS = [
  "solve_status", "solve_attempts", "solve_error", "solve_claimed_at", "solve_submitted_at",
  "astrometry_submission_id", "astrometry_job_id", "solved_at", "sky_ra_deg", "sky_dec_deg",
  "sky_radius_deg", "field_width_deg", "field_height_deg", "pixel_scale_arcsec", "orientation_deg",
  "parity", "wcs", "steersman_tried",
];

function checkSignedInSolvePermissions() {
  const quoted = (names) => names.map((name) => `'${name}'`).join(", ");
  const rows = readOnlyQuery(`
    select 'update ' || c as what, has_column_privilege('authenticated', 'public.posts', c, 'UPDATE') as allowed
      from unnest(array[${quoted([...SOLVE_COLUMNS, "solve_requested"])}]) c
    union all
    select 'insert ' || c, has_column_privilege('authenticated', 'public.posts', c, 'INSERT')
      from unnest(array[${quoted([...SOLVE_COLUMNS, "solve_requested"])}]) c
    union all
    select 'write post_targets ' || p, has_table_privilege('authenticated', 'public.post_targets', p)
      from unnest(array['INSERT', 'UPDATE', 'DELETE']) p
    union all
    select 'call ' || p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE')
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'plate\\_solve\\_%'
  `);
  const allowed = Object.fromEntries(rows.map((row) => [row.what, row.allowed]));

  check("signed-in users can choose whether their photo is solved", allowed["insert solve_requested"] === true);
  check("signed-in users cannot change that choice afterwards", allowed["update solve_requested"] === false);
  for (const column of SOLVE_COLUMNS) {
    check(`signed-in users cannot set ${column}`, allowed[`insert ${column}`] === false && allowed[`update ${column}`] === false);
  }
  for (const privilege of ["INSERT", "UPDATE", "DELETE"]) {
    check(`signed-in users cannot ${privilege.toLowerCase()} objects in photos`, allowed[`write post_targets ${privilege}`] === false);
  }
  const solveFunctions = rows.filter((row) => row.what.startsWith("call "));
  check("all five plate_solve functions exist", solveFunctions.length === 5, String(solveFunctions.length));
  for (const row of solveFunctions) check(`signed-in users cannot ${row.what}`, row.allowed === false);
}

/**
 * Runs the live profile photo rule (read from the database, not copied here) on sample values,
 * and checks the avatars bucket settings.
 */
function checkAvatarRules() {
  const [constraint] = readOnlyQuery(
    "select pg_get_constraintdef(oid) as definition from pg_constraint where conname = 'profiles_avatar_path_own_folder'",
  );
  check("profiles have the avatar folder rule", Boolean(constraint));
  if (constraint) {
    const expression = /^CHECK \((.*)\)$/s.exec(constraint.definition)?.[1];
    const owner = "11111111-2222-4333-8444-555555555555";
    const other = "99999999-8888-4777-8666-555555555555";
    const photo = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const samples = [
      ["a photo in your own folder", `${owner}/${photo}.jpg`, true],
      ["a photo in someone else's folder", `${other}/${photo}.jpg`, false],
      ["an outside link", `https://example.com/${owner}/${photo}.jpg`, false],
      ["a path with extra folders", `${owner}/x/${photo}.jpg`, false],
      ["a file that is not a .jpg", `${owner}/${photo}.png`, false],
      ["a name that is not a random id", `${owner}/me.jpg`, false],
    ];
    const values = samples.map(([, path], index) => `(${index}, '${owner}'::uuid, '${path}')`).join(", ");
    const rows = readOnlyQuery(
      `select i, (${expression}) as allowed from (values ${values}) as t(i, id, avatar_path) order by i`,
    );
    samples.forEach(([label, , expected], index) => {
      check(`avatar rule: ${label} is ${expected ? "allowed" : "refused"}`, rows[index]?.allowed === expected);
    });
  }

  const [bucket] = readOnlyQuery(
    "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'",
  );
  check(
    "the avatars bucket is public, JPEG only, up to 1 MB",
    bucket?.public === true &&
      Number(bucket.file_size_limit) === 1048576 &&
      JSON.stringify(bucket.allowed_mime_types) === JSON.stringify(["image/jpeg"]),
    JSON.stringify(bucket),
  );
}

async function main() {
  const read = await fetch(`${url}/rest/v1/posts?select=id&limit=1`, { headers });
  check("someone not signed in cannot read posts", read.status === 401 || read.status === 403, String(read.status));

  const feed = await fetch(`${url}/rest/v1/rpc/feed_posts`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: "{}",
  });
  check("someone not signed in cannot load the feed", feed.status === 401 || feed.status === 403 || feed.status === 404, String(feed.status));

  const insert = await fetch(`${url}/rest/v1/posts`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ image_path: "x/x.jpg", preview_path: "x/x_preview.jpg", image_width: 1, image_height: 1 }),
  });
  check("someone not signed in cannot post", insert.status === 401 || insert.status === 403, String(insert.status));

  const upload = await fetch(`${url}/storage/v1/object/post-images/anyone/test.jpg`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "image/jpeg" },
    body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
  });
  check("someone not signed in cannot upload images", upload.status >= 400 && upload.status < 500, String(upload.status));

  const list = await fetch(`${url}/storage/v1/object/list/post-images`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: "", limit: 10 }),
  });
  const listed = list.ok ? await list.json() : [];
  check("someone not signed in cannot list the images", !list.ok || listed.length === 0, `${list.status}, ${listed.length} files`);

  const reactions = await fetch(`${url}/rest/v1/reactions?select=post_id&limit=1`, { headers });
  check("someone not signed in cannot read reactions", reactions.status === 401 || reactions.status === 403, String(reactions.status));

  const react = await fetch(`${url}/rest/v1/reactions`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ post_id: "00000000-0000-0000-0000-000000000000", type: "star" }),
  });
  check("someone not signed in cannot react", react.status === 401 || react.status === 403, String(react.status));

  for (const [name, body] of [
    ["plate_solve_claim_uploads", { max_posts: 1 }],
    ["plate_solve_claim_checks", { max_posts: 1 }],
    ["plate_solve_expire", {}],
    ["plate_solve_save", { post: "00000000-0000-0000-0000-000000000000", result: {}, objects: [] }],
    ["plate_solve_candidates", { center_ra_deg: 0, center_dec_deg: 0, radius_deg: 1 }],
    ["count_posts", {}],
  ]) {
    const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    check(`someone not signed in cannot call ${name}`, [401, 403, 404].includes(response.status), String(response.status));
  }

  const objects = await fetch(`${url}/rest/v1/post_targets?select=post_id&limit=1`, { headers });
  check("someone not signed in cannot read objects in photos", objects.status === 401 || objects.status === 403, String(objects.status));

  const solver = await fetch(`${url}/functions/v1/plate-solve`, { method: "POST", headers, body: "{}" });
  check("the plate-solve function refuses the public key", solver.status === 401 || solver.status === 403 || solver.status === 404, String(solver.status));

  const category = await fetch(`${url}/rest/v1/targets?id=eq.NGC1976&select=category`, { headers });
  check("targets have a category (M42 is a nebula)", (await category.json())[0]?.category === "nebula");

  const avatarUpload = await fetch(`${url}/storage/v1/object/avatars/anyone/test.jpg`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "image/jpeg" },
    body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
  });
  check("someone not signed in cannot upload a profile photo", avatarUpload.status >= 400 && avatarUpload.status < 500, String(avatarUpload.status));

  checkSignedInSolvePermissions();
  checkAvatarRules();

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
