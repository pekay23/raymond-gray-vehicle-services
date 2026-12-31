import { Database } from "bun:sqlite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { CUSTOMER_ISSUER, type CustomerDatabase, type Statement, type CustomerRuntime } from "../src/lib/customer/runtime";
import { CustomerStore, FLOW_COOKIE, SESSION_COOKIE, randomToken } from "../src/lib/customer/store";
import { customerAuthHandler } from "../src/lib/customer/handlers";
import { createCustomerOidc, type CustomerOidc } from "../src/lib/customer/oidc";
import type { CustomFetch } from "openid-client";

function database() {
  const sql = new Database(":memory:");
  sql.exec(readFileSync("migrations/customer/0001_customer_sessions.sql", "utf8"));
  sql.query("INSERT INTO customer_links VALUES(?,?,?,?,?,1,1)").run("c1", CUSTOMER_ISSUER, "sub1", "vmms-1", "evidence-1");
  sql.query("INSERT INTO customer_vehicle_links VALUES(?,?,?,1)").run("c1", "vehicle-1", "vehicle-evidence");
  const db: CustomerDatabase = {
    prepare(query: string) {
      let args: (string | number | null)[] = [];
      const statement: Statement = {
        bind(...values) { args = values; return statement; },
        async first<T>() { return (sql.query(query).get(...args) as T | null); },
        async all<T>() { return { results: sql.query(query).all(...args) as T[] }; },
        async run() { sql.query(query).run(...args); return { success: true }; },
      };
      return statement;
    },
  };
  return { sql, db };
}
const origin = "https://services.example.test";
const req = (path: string, init?: RequestInit) => new Request(origin + path, init);
const sessionRequest = (token: string) => req("/api/auth/customer/session", { headers: { cookie: SESSION_COOKIE + "=" + token } });
function config(db: CustomerDatabase): CustomerRuntime {
  return { CUSTOMER_DB: db, CUSTOMER_AUTH_ENABLED: "true", CUSTOMER_ORIGIN: origin,
    CUSTOMER_OIDC_CLIENT_ID: "synthetic-client", CUSTOMER_OIDC_CLIENT_SECRET: "synthetic-secret" };
}
function cookieValue(response: Response, name: string) {
  return response.headers.getSetCookie().find(x => x.startsWith(name + "="))?.split(";")[0].slice(name.length + 1) ?? "";
}
test("sessions, explicit links, revocation and durable consent", async () => {
  const { db, sql } = database();
  let time = 1000;
  const store = new CustomerStore(db, () => time);
  const token = randomToken();
  assert.equal(await store.createSession(CUSTOMER_ISSUER, "unlinked", token, "sid1"), false);
  assert(await store.createSession(CUSTOMER_ISSUER, "sub1", token, "sid1"));
  const link = await store.resolve(sessionRequest(token)); assert(link);
  assert.deepEqual(link.vehicleReferences, ["vehicle-1"]);
  const input = { externalRequestId: "request-1", deliveryId: randomToken(), quoteId: "quote-1",
    disclosureDigest: "a".repeat(64), decision: "accept" as const };
  assert.equal(await store.consent(link, input), "vehicle-services:" + input.deliveryId);
  assert.equal(await store.consent(link, input), "vehicle-services:" + input.deliveryId);
  assert.equal(await store.consent(link, { ...input, disclosureDigest: "b".repeat(64) }), null);
  sql.query("UPDATE customer_vehicle_links SET active=0,evidence_reference='synthetic-revocation' WHERE customer_id='c1'").run();
  assert.deepEqual((await store.resolve(sessionRequest(token)))?.vehicleReferences, []);
  sql.query("UPDATE customer_links SET version=version+1 WHERE id='c1'").run();
  assert.equal(await store.resolve(sessionRequest(token)), null);
  assert.equal(await store.consent(link, input), null);
  assert(await store.createSession(CUSTOMER_ISSUER, "sub1", token + "2", "sid2"));
  time += 3601;
  assert.equal(await store.resolve(sessionRequest(token + "2")), null);
  const active = randomToken();
  assert(await store.createSession(CUSTOMER_ISSUER, "sub1", active, "sid3"));
  await store.backchannel({ issuer: CUSTOMER_ISSUER, sid: "sid3", subject: "other", jti: "wrong-subject", issuedAt: time });
  assert(await store.resolve(sessionRequest(active)));
  await store.backchannel({ issuer: CUSTOMER_ISSUER, sid: "sid3", subject: "sub1", jti: "correct", issuedAt: time });
  assert.equal(await store.resolve(sessionRequest(active)), null);
  assert.equal(await store.createSession(CUSTOMER_ISSUER, "sub1", randomToken(), "sid3"), false);
  await store.backchannel({ issuer: CUSTOMER_ISSUER, sid: "sid3", subject: "sub1", jti: "correct", issuedAt: time });
  sql.close();
});
test("browser-bound one-use callback, session reuse, logout CSRF and unlinked denial", async () => {
  const { db, sql } = database();
  const env = config(db);
  let state = "", subject = "sub1", exchanges = 0;
  const provider: CustomerOidc = {
    async authorize() { state = randomToken(); return { state, nonce: "nonce", verifier: "verifier", url: new URL(CUSTOMER_ISSUER + "/authorize") }; },
    async exchange(_url, tx) { exchanges++; assert.equal(tx.nonce, "nonce"); assert.equal(tx.verifier, "verifier"); return { issuer: CUSTOMER_ISSUER, subject, sessionId: "sid1" }; },
    async logout() { return null; },
    async verifyLogout() { throw new Error("unused"); },
  };
  const deps = { env, provider: () => provider };
  const login = await customerAuthHandler(req("/api/auth/customer/login?returnTo=https://evil.test"), "login", deps);
  const browser = cookieValue(login, FLOW_COOKIE); assert(browser);
  const callback = (b: string) => req("/api/auth/customer/oidc/callback?state=" + state + "&code=synthetic", { headers: { cookie: FLOW_COOKIE + "=" + b } });
  assert.match((await customerAuthHandler(callback(randomToken()), "callback", deps)).headers.get("location") ?? "", /account=failed/);
  const response = await customerAuthHandler(callback(browser), "callback", deps);
  assert.equal(response.status, 303); assert.equal(response.headers.get("location"), "/book/catchment");
  const token = cookieValue(response, SESSION_COOKIE); assert(token);
  assert.match(response.headers.getSetCookie().join(";"), /Secure; HttpOnly; SameSite=Lax/);
  assert.match((await customerAuthHandler(callback(browser), "callback", deps)).headers.get("location") ?? "", /account=failed/);
  assert.equal(exchanges, 1);
  const status = await customerAuthHandler(sessionRequest(token), "session", deps);
  assert.deepEqual(await status.json(), { configured: true, authenticated: true, vehicles: ["vehicle-1"] });
  assert.equal((await customerAuthHandler(req("/api/auth/customer/logout", { method: "POST", headers: { origin: "https://evil.test", cookie: SESSION_COOKIE + "=" + token } }), "logout", deps)).status, 403);
  assert.equal((await customerAuthHandler(req("/api/auth/customer/logout", { method: "POST", headers: { origin, cookie: SESSION_COOKIE + "=" + token } }), "logout", deps)).status, 303);
  assert.equal((await new CustomerStore(db).resolve(sessionRequest(token))), null);
  subject = "unlinked";
  const next = await customerAuthHandler(req("/api/auth/customer/login"), "login", deps);
  const pending = await customerAuthHandler(callback(cookieValue(next, FLOW_COOKIE)), "callback", deps);
  assert.match(pending.headers.get("location") ?? "", /account=pending/);
  assert.equal(cookieValue(pending, SESSION_COOKIE), "");
  sql.close();
});
test("OIDC validates signed claims, nonce and audience with synthetic discovery and JWKS", async () => {
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...keys.publicKey.export({ format: "jwk" }), kid: "test", alg: "RS256", use: "sig" };
  let nonce = "", challenge = "", invalid = "", tokenCalls = 0, enforceReplay = false;
  const usedCodes = new Set<string>();
  const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const transport = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/.well-known/openid-configuration")) return Response.json({
      issuer: CUSTOMER_ISSUER, authorization_endpoint: CUSTOMER_ISSUER + "/oauth2/authorize",
      token_endpoint: CUSTOMER_ISSUER + "/oauth2/token", jwks_uri: CUSTOMER_ISSUER + "/jwks",
      response_types_supported: ["code"], subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"], token_endpoint_auth_methods_supported: ["client_secret_basic"],
    });
    if (url.pathname.endsWith("/jwks")) return Response.json({ keys: [jwk] });
    if (url.pathname.endsWith("/oauth2/token")) {
      tokenCalls++;
      const headers = new Headers(init?.headers);
      assert.match(headers.get("authorization") ?? "", /^Basic /);
      const form = new URLSearchParams(String(init?.body));
      const verifier = form.get("code_verifier") ?? "", code = form.get("code") ?? "";
      if (createHash("sha256").update(verifier).digest("base64url") !== challenge ||
          (enforceReplay && usedCodes.has(code))) return Response.json({ error: "invalid_grant" }, { status: 400 });
      if (enforceReplay) usedCodes.add(code);
      const now = Math.floor(Date.now() / 1000);
      const payload = { iss: invalid === "issuer" ? "https://evil.test" : CUSTOMER_ISSUER,
        sub: "sub1", sid: "sid1", aud: invalid === "audience" ? "other" : "synthetic-client", iat: now,
        exp: invalid === "expired" ? now - 600 : now + 300, nonce: invalid === "nonce" ? "wrong" : nonce };
      const unsigned = encode({ alg: "RS256", kid: "test" }) + "." + encode(payload);
      const signature = sign("RSA-SHA256", Buffer.from(unsigned), invalid === "signature" ? other.privateKey : keys.privateKey).toString("base64url");
      return Response.json({ access_token: "synthetic", token_type: "Bearer", id_token: unsigned + "." + signature });
    }
    throw new Error("Unexpected synthetic endpoint " + url.pathname);
  }) as CustomFetch;
  const provider = createCustomerOidc({ issuer: CUSTOMER_ISSUER, origin, clientId: "synthetic-client", secret: "synthetic-secret" }, transport);
  const auth = await provider.authorize(); nonce = auth.nonce; challenge = auth.url.searchParams.get("code_challenge") ?? "";
  assert.equal(auth.url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(auth.url.searchParams.get("scope"), "openid");
  const callback = new URL(origin + "/api/auth/customer/oidc/callback?code=synthetic&state=" + auth.state);
  assert.deepEqual(await provider.exchange(callback, auth), { issuer: CUSTOMER_ISSUER, subject: "sub1", sessionId: "sid1" });
  for (invalid of ["issuer", "audience", "expired", "nonce", "signature"])
    await assert.rejects(() => provider.exchange(callback, auth), invalid);
  await assert.rejects(() => provider.exchange(callback, { ...auth, verifier: "wrong-verifier" }));
  invalid = ""; enforceReplay = true;
  await provider.exchange(callback, auth);
  await assert.rejects(() => provider.exchange(callback, auth));
  const logout = (overrides: Record<string, unknown> = {}, badSignature = false) => {
    const now = Math.floor(Date.now() / 1000);
    const payload = { iss: CUSTOMER_ISSUER, aud: "synthetic-client", iat: now, jti: "logout-1",
      sid: "sid1", sub: "sub1", events: { "http://schemas.openid.net/event/backchannel-logout": {} }, ...overrides };
    const unsigned = encode({ alg: "RS256", kid: "test" }) + "." + encode(payload);
    return unsigned + "." + sign("RSA-SHA256", Buffer.from(unsigned), badSignature ? other.privateKey : keys.privateKey).toString("base64url");
  };
  assert.deepEqual(await provider.verifyLogout(logout()), { issuer: CUSTOMER_ISSUER, sid: "sid1", subject: "sub1", jti: "logout-1", issuedAt: Math.floor(Date.now() / 1000) });
  for (const bad of [logout({ nonce: "forbidden" }), logout({ aud: "other" }), logout({ events: {} }),
    logout({ iat: Math.floor(Date.now() / 1000) - 900 }), logout({}, true)])
    await assert.rejects(() => provider.verifyLogout(bad));
  const badState = new URL(callback); badState.searchParams.set("state", "wrong");
  const before = tokenCalls;
  await assert.rejects(() => provider.exchange(badState, auth));
  assert.equal(tokenCalls, before);
});

import { handleV2 } from "../src/lib/catchment/v2-gateway";
import { customerIdentityFor } from "../src/lib/customer/store";
test("catchment uses the live session and durable consent before signing", async () => {
  const { db, sql } = database();
  const store = new CustomerStore(db), token = randomToken();
  assert(await store.createSession(CUSTOMER_ISSUER, "sub1", token, "sid1"));
  const externalRequestId = crypto.randomUUID(), deliveryId = crypto.randomUUID();
  const env = { VMMS_CATCHMENT_V2_ENABLED: "true", VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: "true",
    VMMS_ORIGIN: "https://vmms.example.test", VEHICLE_SERVICES_ORIGIN: origin,
    VMMS_V2_KEY_ID: "synthetic", VMMS_V2_HMAC_SECRET: "s".repeat(32) };
  const sent: string[] = [];
  const fetcher = (async (_url: unknown, init?: RequestInit) => {
    sent.push(String(init?.body));
    const body = JSON.parse(String(init?.body));
    assert.equal(body.customerSubject, "vmms-1");
    assert.equal(body.consentReference, "vehicle-services:" + deliveryId);
    return Response.json({ contractVersion: 2, externalRequestId, requestId: externalRequestId,
      state: "manual-review", eligibility: "manual-review", quote: null });
  }) as typeof fetch;
  const deps = { env, ready: true, identity: customerIdentityFor(db), fetcher };
  const command = { externalRequestId, deliveryId, quoteId: null, disclosureDigest: null, decision: "callback", consent: true };
  const call = (body: unknown, cookieToken = token) => handleV2(req("/api/catchment-v2/approval", {
    method: "POST", headers: { origin, "content-type": "application/json", cookie: SESSION_COOKIE + "=" + cookieToken },
    body: JSON.stringify(body),
  }), "approval", deps);
  assert.equal((await call(command)).status, 200);
  assert.equal((await call(command)).status, 200);
  assert.equal(sent[0], sent[1]);
  assert.equal((await call({ ...command, decision: "accept", quoteId: crypto.randomUUID(), disclosureDigest: "a".repeat(64) })).status, 409);
  assert.equal(sent.length, 2);
  sql.query("UPDATE customer_links SET active=0,evidence_reference='synthetic-revocation' WHERE id='c1'").run();
  assert.equal((await call(command)).status, 403);
  sql.close();
});

test("back-channel endpoint revokes only a verified provider session", async () => {
  const { db, sql } = database();
  const store = new CustomerStore(db), token = randomToken();
  assert(await store.createSession(CUSTOMER_ISSUER, "sub1", token, "sid-backchannel"));
  const provider: CustomerOidc = {
    async authorize() { throw new Error("unused"); },
    async exchange() { throw new Error("unused"); },
    async logout() { return null; },
    async verifyLogout(value) {
      if (value !== "verified") throw new Error("invalid");
      return { issuer: CUSTOMER_ISSUER, sid: "sid-backchannel", subject: "sub1", jti: "event-1", issuedAt: Math.floor(Date.now() / 1000) };
    },
  };
  const deps = { env: config(db), provider: () => provider };
  const logout = (value: string) => req("/api/auth/customer/oidc/backchannel-logout", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ logout_token: value }),
  });
  assert.equal((await customerAuthHandler(logout("invalid"), "backchannel", deps)).status, 400);
  assert(await store.resolve(sessionRequest(token)));
  assert.equal((await customerAuthHandler(logout("verified"), "backchannel", deps)).status, 200);
  assert.equal(await store.resolve(sessionRequest(token)), null);
  assert.equal((await customerAuthHandler(logout("verified"), "backchannel", deps)).status, 200);
  sql.close();
});

import { stagingCatchment, STAGING_REQUEST_ID, STAGING_KEY_ID, STAGING_VMMS_ORIGIN } from "../src/lib/customer/staging-catchment";
test("staging adapter requires isolated bindings and limits synthetic identity and destination", async () => {
  const { db, sql } = database();
  const store = new CustomerStore(db), token = randomToken();
  assert(await store.createSession(CUSTOMER_ISSUER, "sub1", token, "sid-stage"));
  const stage = "https://raymond-gray-vehicle-services-staging.example.workers.dev";
  const externalRequestId = STAGING_REQUEST_ID, deliveryId = crypto.randomUUID();
  const call = () => new Request(stage + "/api/catchment-v2/tracking", { method: "POST",
    headers: { origin: stage, "content-type": "application/json", cookie: SESSION_COOKIE + "=" + token },
    body: JSON.stringify({ externalRequestId, deliveryId }) });
  let calls = 0;
  const env = { STAGING_CATCHMENT_SYNTHETIC_ENABLED: "true", STAGING_CATCHMENT_ORIGIN: stage,
    STAGING_CATCHMENT_KEY_ID: STAGING_KEY_ID, STAGING_CATCHMENT_HMAC_SECRET: "s".repeat(32),
    STAGING_CUSTOMER_DB: db, STAGING_VMMS: { async fetch(request: Request) {
      calls++;
      assert.equal(new URL(request.url).origin, STAGING_VMMS_ORIGIN);
      assert(request.headers.get("x-vehicle-services-signature"));
      return Response.json({ contractVersion: 2, externalRequestId, requestId: externalRequestId,
        state: "manual-review", eligibility: "manual-review", quote: null });
    } } };
  assert.equal((await stagingCatchment(call(), "tracking", { ...env, STAGING_CATCHMENT_SYNTHETIC_ENABLED: "false" })).status, 503);
  assert.equal((await stagingCatchment(call(), "tracking", { ...env, STAGING_CATCHMENT_ORIGIN: origin })).status, 503);
  assert.equal((await stagingCatchment(call(), "tracking", env)).status, 403);
  assert.equal(calls, 0);
  sql.query("INSERT INTO customer_links VALUES(?,?,?,?,?,1,1)").run("stage", CUSTOMER_ISSUER, "stage-sub", "rg-catchment-pilot-customer-20261231", "synthetic-evidence");
  sql.query("INSERT INTO customer_vehicle_links VALUES(?,?,?,1)").run("stage", "rg-catchment-pilot-vehicle-20261231", "synthetic-evidence");
  const stageToken = randomToken();
  assert(await store.createSession(CUSTOMER_ISSUER, "stage-sub", stageToken, "sid-stage-2"));
  sql.exec(readFileSync("migrations/staging/0001_synthetic_budget.sql", "utf8"));
  const now = Math.floor(Date.now() / 1000);
  sql.query("INSERT INTO staging_catchment_budget VALUES(?,?,?,0)").run("catchment-synthetic-v2", now - 1, now + 300);
  const request = call(); request.headers.set("cookie", SESSION_COOKIE + "=" + stageToken);
  assert.equal((await stagingCatchment(request, "tracking", env)).status, 200);
  assert.equal(calls, 1);
  const outside = new Request(stage + "/api/catchment-v2/tracking", { method: "POST",
    headers: { origin: stage, "content-type": "application/json", cookie: SESSION_COOKIE + "=" + stageToken },
    body: JSON.stringify({ externalRequestId: crypto.randomUUID(), deliveryId }) });
  assert.equal((await stagingCatchment(outside, "tracking", env)).status, 503);
  assert.equal(calls, 1);
  const scoped = () => { const r = call(); r.headers.set("cookie", SESSION_COOKIE + "=" + stageToken); return r; };
  for (let i = 1; i < 20; i++) assert.equal((await stagingCatchment(scoped(), "tracking", env)).status, 200);
  assert.equal((await stagingCatchment(scoped(), "tracking", env)).status, 502);
  assert.equal(calls, 20);
  assert.throws(() => sql.query("UPDATE staging_catchment_budget SET used=0").run());
  assert.throws(() => sql.query("DELETE FROM staging_catchment_budget").run());
  sql.close();
});
