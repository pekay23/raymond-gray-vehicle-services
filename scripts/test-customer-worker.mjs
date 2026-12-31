import { Miniflare } from "miniflare";
import { createHash, randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const bundle = process.env.CUSTOMER_WORKER_BUNDLE;
assert(bundle, "Set CUSTOMER_WORKER_BUNDLE to the prepared bundle directory");
const modules = {};
for (const file of await readdir(bundle, { recursive: true })) {
  if (!/\.(js|mjs|json)$/.test(file)) continue;
  modules[file] = { type: file.endsWith(".json") ? "json" : "esm", contents: await readFile(resolve(bundle, file), "utf8") };
}
const txt = value => ({ type: "text", value });
const mf = new Miniflare({ host: "127.0.0.1", port: 0, workers: [{ config: {
  name: "customer-fixture", manifest: { mainModule: "index.js", modulesRoot: resolve(bundle), modules },
  compatibilityDate: "2026-12-23",
  env: { CUSTOMER_DB: { type: "d1", id: "synthetic-customer-database" },
    CUSTOMER_AUTH_ENABLED: txt("true"), CUSTOMER_ORIGIN: txt("https://vehicleservices.raymond-gray.org"),
    CUSTOMER_OIDC_CLIENT_ID: txt("synthetic-client"), CUSTOMER_OIDC_CLIENT_SECRET: txt("synthetic-secret-long-enough"),
    VMMS_CATCHMENT_V2_ENABLED: txt("true"), VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: txt("true"),
    VMMS_ORIGIN: txt("https://vmms.example.test"), VEHICLE_SERVICES_ORIGIN: txt("https://vehicleservices.raymond-gray.org"),
    VMMS_V2_KEY_ID: txt("synthetic"), VMMS_V2_HMAC_SECRET: txt("s".repeat(32)) },
} }] });
try {
  const db = await mf.getD1Database("CUSTOMER_DB");
  const sql = await readFile("migrations/customer/0001_customer_sessions.sql", "utf8");
  // D1's exec splits on newlines, so submit complete SQL statements including triggers.
  const statements = sql.replace(/^--.*$/gm, "").split(/;\s*(?=(?:CREATE|PRAGMA|$))/i).filter(x => x.trim());
  for (const statement of statements) await db.prepare(statement).run();
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  const now = Math.floor(Date.now() / 1000);
  await db.prepare("INSERT INTO customer_links(id,issuer,subject,vmms_subject,evidence_reference,active) VALUES(?,?,?,?,?,1)")
    .bind("synthetic-customer", "https://auth.raymond-gray.org/api/auth", "synthetic-sub", "synthetic-vmms", "synthetic-evidence").run();
  await db.prepare("INSERT INTO customer_vehicle_links VALUES(?,?,?,1)").bind("synthetic-customer", "synthetic-vehicle", "synthetic-evidence").run();
  await db.prepare("INSERT INTO customer_sessions VALUES(?,?,?,?,?,?)").bind(hash, "synthetic-customer", 1, "synthetic-sid", now, now + 3600).run();
  const worker = await mf.getWorker("customer-fixture");
  const request = (path, init = {}) => worker.fetch("https://vehicleservices.raymond-gray.org" + path, {
    ...init, headers: { cookie: "__Host-rg-customer=" + token, ...init.headers },
  });
  let session = await request("/api/auth/customer/session");
  assert.equal(session.status, 200, await session.clone().text());
  assert.deepEqual(await session.json(), { configured: true, authenticated: true, vehicles: ["synthetic-vehicle"] });
  const denied = await request("/api/catchment-v2/submission", { method: "POST",
    headers: { origin: "https://vehicleservices.raymond-gray.org", "content-type": "application/json" },
    body: JSON.stringify({ externalRequestId: crypto.randomUUID(), deliveryId: crypto.randomUUID(), revision: 1,
      vehicleReference: "unlinked", service: "home", pickup: { address: "Synthetic", point: null, correctedByCustomer: true,
        capture: { source: "manual", capturedAt: new Date().toISOString(), accuracyMetres: null } },
      destination: null, condition: "Synthetic", destinationAgreement: false }) });
  assert.equal(denied.status, 403);
  const blocked = await request("/api/auth/customer/logout", { method: "POST", headers: { origin: "https://evil.example" } });
  assert.equal(blocked.status, 403);
  await db.prepare("UPDATE customer_links SET active=0,evidence_reference='synthetic-revocation' WHERE id=?").bind("synthetic-customer").run();
  session = await request("/api/auth/customer/session");
  assert.deepEqual(await session.json(), { configured: true, authenticated: false, vehicles: [] });
  const audit = await db.prepare("SELECT event FROM customer_link_audit ORDER BY id").all();
  assert(audit.results.some(x => x.event === "customer-link-revoked"));
  console.log("PASS production Worker entry, D1 session reuse, CSRF, revocation and audit");
} finally { await mf.dispose(); }
