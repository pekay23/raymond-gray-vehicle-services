import { Database } from "bun:sqlite";
import { mock, test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

mock.module("cloudflare:workers", () => ({
  WorkerEntrypoint: class { constructor(ctx, env) { this.env = env; } },
}));
const { default: worker, SyntheticCatchmentProof } = await import("../catchment-proof-worker");
function database() {
  const sql = new Database(":memory:");
  for (const path of ["migrations/staging/0001_synthetic_budget.sql", "migrations/staging/0002_proof_run.sql"])
    sql.exec(readFileSync(path, "utf8"));
  const db = { prepare(query) {
    let args = [];
    const statement = {
      bind(...values) { args = values; return statement; },
      async first() { return sql.query(query).get(...args); },
      async all() { return { results: sql.query(query).all(...args) }; },
      async run() { sql.query(query).run(...args); return { success: true }; },
    };
    return statement;
  } };
  return { sql, db };
}
test("private proof denies HTTP, disabled and expired windows, and consumes a claim even on failure", async () => {
  const { sql, db } = database();
  const now = Math.floor(Date.now() / 1000);
  const env = { STAGING_CUSTOMER_DB: db, STAGING_SYNTHETIC_SESSION_TOKEN: "a".repeat(64),
    STAGING_CATCHMENT_SYNTHETIC_ENABLED: "true", STAGING_CATCHMENT_ORIGIN: "https://invalid.example" };
  const proof = new SyntheticCatchmentProof(undefined, env);
  assert.equal(worker.fetch().status, 404);
  const disabled = new SyntheticCatchmentProof(undefined, { ...env, STAGING_CATCHMENT_SYNTHETIC_ENABLED: "false" });
  assert.deepEqual(await disabled.run(), { status: "disabled" });
  assert.deepEqual(await proof.run(), { status: "unavailable" });
  sql.query("INSERT INTO staging_proof_run VALUES('catchment-synthetic-v2','ready',NULL)").run();
  sql.query("INSERT INTO staging_catchment_budget VALUES('catchment-synthetic-v2',?,?,0)").run(now-1000, now-100);
  assert.deepEqual(await proof.run(), { status: "unavailable" });
  sql.query("UPDATE staging_catchment_budget SET used=used+1").run();
  // A used budget cannot be claimed by another invocation.
  assert.deepEqual(await proof.run(), { status: "unavailable" });
  sql.close();
  const active = database();
  active.sql.query("INSERT INTO staging_proof_run VALUES('catchment-synthetic-v2','ready',NULL)").run();
  active.sql.query("INSERT INTO staging_catchment_budget VALUES('catchment-synthetic-v2',?,?,0)").run(now-1, now+300);
  const once = new SyntheticCatchmentProof(undefined, { ...env, STAGING_CUSTOMER_DB: active.db });
  assert.deepEqual(await once.run(), { status: "complete", results: [{ action: "zone", status: 503 }] });
  assert.deepEqual(await once.run(), { status: "unavailable" });
  assert.equal(active.sql.query("SELECT result FROM staging_proof_run").get().result, '[{"action":"zone","status":503}]');
  active.sql.close();
});
