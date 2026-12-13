// Tests the auth input rules and error messages (src/shared/auth/validation.ts, errors.ts).
// Usage: node scripts/auth-tests/run.js

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.resolve(path.dirname(require.resolve("./run")), "../..");
const auth = path.join(root, "src/shared/auth");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "astral-auth-tests-"));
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
    path.join(auth, "validation.ts"),
    path.join(auth, "errors.ts"),
  ],
  { stdio: "inherit" },
);
if (compiled.status !== 0) process.exit(compiled.status ?? 1);
const v = require(path.join(outDir, "validation.js"));
const { authErrorMessage } = require(path.join(outDir, "errors.js"));
fs.rmSync(outDir, { recursive: true, force: true });

let failures = 0;
const check = (name, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`}`);
};
const valid = (name, message) => check(name, message, null);
const invalid = (name, message) => check(name, message !== null, true);

console.log("== Email");
valid("normal address", v.validateEmail("star@example.com"));
valid("spaces and capitals are cleaned up", v.validateEmail("  Star@Example.COM "));
check("normalised to lower case", v.normalizeEmail("  Star@Example.COM "), "star@example.com");
invalid("empty", v.validateEmail("   "));
invalid("no @", v.validateEmail("star.example.com"));
invalid("no domain dot", v.validateEmail("star@example"));

console.log("\n== Password (minimum 8, as set in Supabase)");
invalid("7 characters", v.validatePassword("Abc1234"));
valid("8 characters", v.validatePassword("Abc12345"));
valid("72 bytes", v.validatePassword("a".repeat(72)));
invalid("73 bytes (bcrypt only uses 72)", v.validatePassword("a".repeat(73)));
invalid("36 emoji = 144 bytes", v.validatePassword("🌟".repeat(36)));
valid("confirmation matches", v.validatePasswordConfirmation("Abc12345", "Abc12345"));
invalid("confirmation differs", v.validatePasswordConfirmation("Abc12345", "Abc12346"));

console.log("\n== Username (same rule as the database)");
valid("letters, digits, underscore", v.validateUsername("star_gazer42"));
check("capitals become lower case", v.normalizeUsername("  StarGazer "), "stargazer");
valid("capitals accepted after lower-casing", v.validateUsername("StarGazer"));
invalid("2 characters", v.validateUsername("ab"));
valid("3 characters", v.validateUsername("abc"));
valid("20 characters", v.validateUsername("a".repeat(20)));
invalid("21 characters", v.validateUsername("a".repeat(21)));
invalid("space inside", v.validateUsername("star gazer"));
invalid("symbol", v.validateUsername("AB!"));
invalid("dot", v.validateUsername("star.gazer"));

console.log("\n== Email code (Supabase: 6 to 10 digits, currently 8)");
valid("8 digits", v.validateCode("72656834"));
valid("spaces removed", v.validateCode("7265 6834"));
check("normalised", v.normalizeCode(" 7265 6834 "), "72656834");
valid("6 digits", v.validateCode("123456"));
invalid("5 digits", v.validateCode("12345"));
invalid("11 digits", v.validateCode("12345678901"));
invalid("letters", v.validateCode("7265683a"));

console.log("\n== Error messages (codes returned by the real project on 2026-12-05)");
check("wrong password", authErrorMessage({ code: "invalid_credentials" }), "Wrong email or password.");
check("wrong or expired code", authErrorMessage({ code: "otp_expired" }).startsWith("That code is wrong or has expired"), true);
check("weak password", authErrorMessage({ code: "weak_password" }).startsWith("That password is too weak"), true);
check("username taken (Postgres 23505)", authErrorMessage({ code: "23505" }), "That username is taken. Try another one.");
check("format rule broken (Postgres 23514)", authErrorMessage({ code: "23514" }).startsWith("That value isn't allowed"), true);
check("existing account", authErrorMessage({ code: "user_already_exists" }).includes("Sign in instead"), true);
check("offline (supabase-js retryable error)", authErrorMessage({ name: "AuthRetryableFetchError", message: "" }).startsWith("No connection"), true);
check("offline (fetch failure)", authErrorMessage(new TypeError("Network request failed")).startsWith("No connection"), true);
check("unknown code", authErrorMessage({ code: "something_new" }), "Something went wrong. Please try again.");
check("not an error object", authErrorMessage(null), "Something went wrong. Please try again.");

console.log(`\n${failures === 0 ? "ALL PASS" : `${failures} FAILED`}`);
process.exitCode = failures === 0 ? 0 : 1;
