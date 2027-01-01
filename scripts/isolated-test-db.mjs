// Fail-fast guard for scripts that run destructive operations (dropDatabase,
// seed resets) against MongoDB. Import and call assertIsolatedTestDatabase()
// with the final connection URI BEFORE connecting or dropping anything.
//
// A script may only proceed when ALL of the following hold:
//   1. GEEKATHON_ISOLATED_TEST_DB=disposable-local-only is set explicitly.
//   2. The URI uses the mongodb:// scheme — mongodb+srv / Atlas is forbidden.
//   3. The host is loopback only (127.0.0.0/8, localhost, ::1).
//   4. The database name matches a disposable test-name pattern and is not a
//      known production/shared database name.
//   5. The URI was not copied from the ambient MONGODB_URI (production fallback).
import assert from "node:assert/strict";

export const TEST_DB_CONFIRM_ENV = "GEEKATHON_ISOLATED_TEST_DB";
export const TEST_DB_CONFIRM_VALUE = "disposable-local-only";

const LOOPBACK_HOST = /^(localhost|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|::1|\[::1\])$/i;
const DISPOSABLE_DB_NAME = /^geekathon_(tf|test|shots)(_[a-z0-9]+)?$/;
const FORBIDDEN_DB_NAMES = new Set([
  "geekathon_2k27",
  "geekathon",
  "admin",
  "config",
  "local",
]);

export function assertIsolatedTestDatabase(uri, { label = "script" } = {}) {
  assert.equal(
    process.env[TEST_DB_CONFIRM_ENV],
    TEST_DB_CONFIRM_VALUE,
    `${label}: refusing to run. Set ${TEST_DB_CONFIRM_ENV}=${TEST_DB_CONFIRM_VALUE} ` +
      "to confirm the target is a disposable local MongoDB database.",
  );
  assert.notEqual(
    uri,
    process.env.MONGODB_URI,
    `${label}: refusing to reuse the ambient MONGODB_URI — test scripts must ` +
      "construct their own loopback URI and never fall back to shared credentials.",
  );

  const parsed = new URL(uri);
  assert.equal(
    parsed.protocol,
    "mongodb:",
    `${label}: only mongodb:// loopback URIs are allowed — mongodb+srv/Atlas is forbidden.`,
  );
  assert.match(
    parsed.hostname,
    LOOPBACK_HOST,
    `${label}: MongoDB host must be loopback (127.0.0.1, localhost or ::1); got "${parsed.hostname}".`,
  );

  const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  assert.ok(dbName, `${label}: connection URI must name a specific database.`);
  const normalized = dbName.toLowerCase();
  assert.ok(
    !FORBIDDEN_DB_NAMES.has(normalized),
    `${label}: "${dbName}" is a protected database name and can never be used by test scripts.`,
  );
  assert.match(
    normalized,
    DISPOSABLE_DB_NAME,
    `${label}: "${dbName}" is not a disposable test database name ` +
      "(expected geekathon_tf_*, geekathon_test_* or geekathon_shots*).",
  );
  return { uri, host: parsed.hostname, dbName };
}
