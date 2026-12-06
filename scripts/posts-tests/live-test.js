// Checks on the live Supabase project that posts, reactions and images are closed to anyone who is
// not signed in, using the app's public key from .env.local. Signed-in behaviour (posting,
// reading the feed, deleting only your own posts) is tested in the app.
// Usage: node scripts/posts-tests/live-test.js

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

  const category = await fetch(`${url}/rest/v1/targets?id=eq.NGC1976&select=category`, { headers });
  check("targets have a category (M42 is a nebula)", (await category.json())[0]?.category === "nebula");

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
