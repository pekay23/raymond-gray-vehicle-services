import { Database } from "bun:sqlite";
import { mock, test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

mock.module("cloudflare:workers", () => ({
  WorkerEntrypoint: class { constructor(ctx, env) { this.env = env; } },
}));
const { default: worker, SyntheticCatchmentProof } = await import("../catchment-proof-worker");
const { CustomerStore } = await import("../src/lib/customer/store");
const { CUSTOMER_ISSUER } = await import("../src/lib/customer/runtime");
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
  const result = await once.run();
  assert.equal(result.verdict, "failed");
  assert.equal(result.results[0].outcome, "unexpected");
  assert.equal(result.results[1].outcome, "unexpected");
  assert.equal(result.results[2].outcome, "skipped");
  assert.deepEqual(await once.run(), { status: "unavailable" });
  assert.deepEqual(JSON.parse(active.sql.query("SELECT result FROM staging_proof_run").get().result).results, result.results);
  active.sql.close();
});

test("expected upstream denials do not prevent authorized checks or count as acceptance", async () => {
  for (const zoneStatus of [409, 403]) {
  const { sql, db } = database();
  sql.exec(readFileSync("migrations/customer/0001_customer_sessions.sql", "utf8"));
  sql.query("INSERT INTO customer_links VALUES(?,?,?,?,?,1,1)").run("pilot", CUSTOMER_ISSUER, "synthetic-sub", "rg-catchment-pilot-customer-20261231", "synthetic-evidence");
  sql.query("INSERT INTO customer_vehicle_links VALUES(?,?,?,1)").run("pilot", "rg-catchment-pilot-vehicle-20261231", "synthetic-evidence");
  const token = "a".repeat(64);
  assert(await new CustomerStore(db).createSession(CUSTOMER_ISSUER, "synthetic-sub", token, "synthetic-sid"));
  const now = Math.floor(Date.now()/1000);
  sql.query("INSERT INTO staging_proof_run VALUES('catchment-synthetic-v2','ready',NULL)").run();
  sql.query("INSERT INTO staging_catchment_budget VALUES('catchment-synthetic-v2',?,?,0)").run(now-1,now+300);
  const paths = [];
  const service = { async fetch(request) {
    const path = new URL(request.url).pathname.split("/").at(-1);
    paths.push(path);
    if (path === "zone") return new Response(null, { status: zoneStatus });
    if (path === "invoice") return new Response(null, { status: 403 });
    return Response.json({ contractVersion: 2, externalRequestId: "c02b4b5b-8b6f-4a31-8c09-1c81a9000004",
      requestId: "00000000-0000-4000-8000-000000000001", state: "manual-review", eligibility: "manual-review", quote: null });
  } };
  const proof = new SyntheticCatchmentProof(undefined, { STAGING_CUSTOMER_DB: db,
    STAGING_SYNTHETIC_SESSION_TOKEN: token, STAGING_CATCHMENT_SYNTHETIC_ENABLED: "true",
    STAGING_CATCHMENT_ORIGIN: "https://raymond-gray-vehicle-services-staging.example.workers.dev",
    STAGING_CATCHMENT_KEY_ID: "rg-catchment-pilot-v2", STAGING_CATCHMENT_HMAC_SECRET: "s".repeat(32), STAGING_VMMS: service });
  const result = await proof.run();
  assert.equal(result.verdict, zoneStatus === 409 ? "passed" : "failed");
  assert.equal(result.results[0].outcome, zoneStatus === 409 ? "expected" : "unexpected");
  assert.deepEqual(paths, ["zone", "requests", "tracking", "approvals", "invoice"]);
  assert.deepEqual(result.results.map(r => r.kind), ["denial-probe","authorized","authorized","authorized","denial-probe"]);
  assert.equal(sql.query("SELECT used FROM staging_catchment_budget").get().used, 5);
  assert.deepEqual(await proof.run(), { status: "unavailable" });
  sql.close();
  }
});
