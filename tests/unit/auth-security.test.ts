import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  createSessionToken,
  hashApiKey,
  hashPassword,
  hashSessionToken,
  verifyApiKey,
  verifyPassword,
} from "../../src/modules/auth/security.js";

test("passwords are salted and verified without storing the original", async () => {
  const first = await hashPassword("local-password-123");
  const second = await hashPassword("local-password-123");

  assert.notEqual(first, second);
  assert.equal(first.includes("local-password-123"), false);
  assert.equal(await verifyPassword("local-password-123", first), true);
  assert.equal(await verifyPassword("another-password", first), false);
  assert.equal(await verifyPassword("local-password-123", "not-a-hash"), false);
});

test("API key persistence uses a digest and rejects mismatches", () => {
  const key = "local-demo-partner-key-change-me";
  const digest = hashApiKey(key);

  assert.notEqual(digest, key);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(verifyApiKey(key, digest), true);
  assert.equal(verifyApiKey(`${key}-wrong`, digest), false);
  assert.equal(verifyApiKey(key, "invalid"), false);
});

test("demo seed remains blocked when either environment setting is production", () => {
  const runSeed = (overrides: NodeJS.ProcessEnv) => spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/seed.ts"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ALLOW_DEMO_SEED: "true",
        DATABASE_URL: "postgres://catraca:catraca@127.0.0.1:1/catraca",
        ...overrides,
      },
      encoding: "utf8",
      timeout: 5_000,
    },
  );

  const environments: NodeJS.ProcessEnv[] = [
    { NODE_ENV: "production", CATRACA_ENV: "local" },
    { NODE_ENV: "development", CATRACA_ENV: "production" },
  ];
  for (const environment of environments) {
    const result = runSeed(environment);
    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "Demo seed skipped in production.\n");
    assert.doesNotMatch(result.stderr, /Database seed failed/);
  }
});

test("session tokens are random opaque values and only their digest is stored", () => {
  const first = createSessionToken();
  const second = createSessionToken();

  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
  assert.equal(hashSessionToken(first).length, 64);
  assert.notEqual(hashSessionToken(first), first);
});
