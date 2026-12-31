import extended from "./fixtures/vmms-extended-v2.json";
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import * as contract from "../src/lib/catchment/v2-contract";
import { handleV2, v2Config } from "../src/lib/catchment/v2-gateway";
import { signDelivery } from "../src/lib/catchment/v2-signing";
import type { IdentityServices } from "../src/lib/catchment/v2-identity";
import schemas from "./fixtures/vmms-proposed-v2.json";
import vector from "./fixtures/vmms-signature-vector.json";

const id = "00000000-0000-4000-8000-000000000001";
const deliveryId = "00000000-0000-4000-8000-000000000002";
const quoteId = "00000000-0000-4000-8000-000000000003";
const env = {
  VMMS_CATCHMENT_V2_ENABLED: "true", VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: "true",
  VMMS_ORIGIN: "https://vmms.example.test", VEHICLE_SERVICES_ORIGIN: "https://services.example.test",
  VMMS_V2_KEY_ID: "test-key", VMMS_V2_HMAC_SECRET: vector.secret,
};
const input = {
  externalRequestId: id, deliveryId, revision: 1, vehicleReference: "linked-vehicle",
  service: "recovery", pickup: { address: "Synthetic pickup", point: { lat: 1, lng: 2 }, correctedByCustomer: true, capture: {source:"manual",capturedAt:"2026-12-31T00:00:00Z",accuracyMetres:null} },
  destination: { address: "Synthetic destination", point: null, correctedByCustomer: false, capture: {source:"manual",capturedAt:"2026-12-31T00:00:00Z",accuracyMetres:null} },
  condition: "Synthetic condition", destinationAgreement: true,
};
const result = { contractVersion: 2, externalRequestId: id, requestId: id, state: "awaiting-approval",
  eligibility: "inbound-exception", quote: { id: quoteId, revision: 1, currency: "GHS",
    lines: [{ code: "synthetic-base", amountMinor: "1000" }], totalMinor: "1000", validUntil: "2099-01-01T00:00:00Z", details: {tariffVersionId:id,payer:"customer",entitlement:{applied:false,creditMinor:"0"},legs:[],safety:"review-required",supplementary:false} } };
const identity: IdentityServices = {
  async resolve() { return { subject: "verified-synthetic-subject", vehicleReferences: ["linked-vehicle"] }; },
  async recordConsent(_link, d) { return "synthetic-consent-" + d.deliveryId; },
};
const request = (body: unknown, origin = env.VEHICLE_SERVICES_ORIGIN) => new Request("https://services.example.test/api/catchment-v2/test", {
  method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
});
const mock = (inspect?: (url: URL, init?: RequestInit) => void): typeof fetch => (async (url: URL | RequestInfo, init?: RequestInit) => {
  inspect?.(new URL(String(url)), init);
  return Response.json(result);
}) as typeof fetch;
const deps = (fetcher = mock()) => ({ env, ready: true, quoteAcceptanceReady: true, identity, fetcher });

test("all four schemas match the copied VMMS proposed-v2 schema snapshot", () => {
  for (const name of ["Submission", "Tracking", "Approval", "Result"] as const) {
    const schema = contract[`vehicleServicesCatchmentV2${name}`];
    assert.deepEqual(z.toJSONSchema(schema), schemas[`proposed-v2/${name.toLowerCase()}` as keyof typeof schemas]);
  }
});
test("signature matches VMMS reference vector and binds the exact path and bytes", () => {
  const h = signDelivery(vector.path, vector.body, vector.headers.deliveryId, vector.headers.keyId, vector.secret, vector.headers.timestamp);
  assert.equal(h["x-vehicle-services-body-sha256"], vector.headers.bodyDigest);
  assert.equal(h["x-vehicle-services-signature"], vector.signature);
  assert.notEqual(signDelivery(vector.path + "/other", vector.body, vector.headers.deliveryId, "test-key", vector.secret, vector.headers.timestamp)["x-vehicle-services-signature"], vector.signature);
  assert.notEqual(signDelivery(vector.path, vector.body + " ", vector.headers.deliveryId, "test-key", vector.secret, vector.headers.timestamp)["x-vehicle-services-signature"], vector.signature);
});
test("production seam and both gates fail closed", async () => {
  assert.equal(v2Config({ ...env, VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: "false" }), null);
  assert.equal((await handleV2(request(input), "submission")).status, 503);
  assert.equal((await handleV2(request(input), "submission", { ...deps(), ready: false })).status, 503);
  assert.equal((await handleV2(request(input, "https://other.test"), "submission", deps())).status, 403);
  assert.equal((await handleV2(request({ ...input, customerSubject: "forged" }), "submission", deps())).status, 400);
  assert.equal((await handleV2(request({ ...input, vehicleReference: "not-linked" }), "submission", deps())).status, 403);
  assert.equal((await handleV2(request({ ...input, destinationAgreement: false }), "submission", deps())).status, 400);
});
test("submission uses verified subject, exact v2 path, and stable delivery on replay", async () => {
  const bodies: string[] = [];
  const deliveries: string[] = [];
  const fetcher = mock((url, init) => {
    assert.equal(url.origin, env.VMMS_ORIGIN);
    assert.equal(url.pathname, contract.vehicleServicesCatchmentV2Paths.submission);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.customerSubject, "verified-synthetic-subject");
    assert.equal("deliveryId" in body, false);
    contract.vehicleServicesCatchmentV2CapturedSubmission.parse(body);
    bodies.push(String(init?.body));
    deliveries.push((init?.headers as Record<string, string>)["x-vehicle-services-delivery-id"]);
  });
  for (let i = 0; i < 2; i++) assert.equal((await handleV2(request(input), "submission", deps(fetcher))).status, 200);
  assert.equal(bodies[0], bodies[1]); assert.deepEqual(deliveries, [deliveryId, deliveryId]);
});
test("tracking and consent use linked identity and reject mismatched results", async () => {
  assert.equal((await handleV2(request({ externalRequestId: id, deliveryId }), "tracking", deps(mock((url, init) => {
    assert.equal(url.pathname, contract.vehicleServicesCatchmentV2Paths.tracking);
    contract.vehicleServicesCatchmentV2Tracking.parse(JSON.parse(String(init?.body)));
  })))).status, 200);
  const approval = { externalRequestId: id, deliveryId, quoteId, decision: "callback", consent: true };
  assert.equal((await handleV2(request({ ...approval, decision: "accept" }), "approval", deps())).status, 409);
  assert.equal((await handleV2(request(approval), "approval", deps(mock((url, init) => {
    assert.equal(url.pathname, contract.vehicleServicesCatchmentV2Paths.approval);
    const body = contract.vehicleServicesCatchmentV2Approval.parse(JSON.parse(String(init?.body)));
    assert.equal(body.decision, "callback"); assert.equal(body.consentReference, "synthetic-consent-" + deliveryId);
  })))).status, 200);
  const mismatched = (async () => Response.json({ ...result, externalRequestId: quoteId })) as typeof fetch;
  assert.equal((await handleV2(request({ externalRequestId: id, deliveryId }), "tracking", deps(mismatched))).status, 502);
  const conflict = (async () => new Response(null, { status: 409 })) as typeof fetch;
  assert.equal((await handleV2(request(approval), "approval", deps(conflict))).status, 409);
  const noConsent = { ...deps(), identity: { ...identity, async recordConsent() { return null; } } };
  assert.equal((await handleV2(request(approval), "approval", noConsent)).status, 503);
});

test("extended schemas match VMMS proposal",()=>{
 for(const [name,schema] of [["captured-submission",contract.vehicleServicesCatchmentV2CapturedSubmission],["detailed-result",contract.vehicleServicesCatchmentV2DetailedResult]] as const)
  assert.deepEqual(z.toJSONSchema(schema,{io:"input"}), (extended as Record<string,unknown>)["proposed-v2/"+name]);
});

import privateSchemas from "./fixtures/vmms-private-v2.json";
test("private zone and invoice schemas match VMMS", () => {
  for (const [key, schema] of [
    ["zone-request", contract.vehicleServicesCatchmentV2ZoneRequest],
    ["zone-result", contract.vehicleServicesCatchmentV2ZoneResult],
    ["invoice-request", contract.vehicleServicesCatchmentV2InvoiceRequest],
    ["invoice-result", contract.vehicleServicesCatchmentV2InvoiceResult],
  ] as const) assert.deepEqual(z.toJSONSchema(schema, { io: "input" }), privateSchemas["proposed-v2/" + key as keyof typeof privateSchemas]);
});

test("acceptance checks the current private quote and signs the consent delivery", async () => {
  const approval = { externalRequestId: id, deliveryId, quoteId, decision: "accept", consent: true };
  const reviewed = { ...result, quote: { ...result.quote, details: { ...result.quote.details, safety: "reviewed" } } };
  const paths: string[] = [];
  const fetcher = (async (url: URL | RequestInfo, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    paths.push(path);
    if (path === contract.vehicleServicesCatchmentV2Paths.approval) {
      const body = contract.vehicleServicesCatchmentV2Approval.parse(JSON.parse(String(init?.body)));
      assert.equal(body.consentReference, "synthetic-consent-" + deliveryId);
      assert.equal((init?.headers as Record<string,string>)["x-vehicle-services-delivery-id"], deliveryId);
    }
    return Response.json(reviewed);
  }) as typeof fetch;
  for (let i = 0; i < 2; i++) assert.equal((await handleV2(request(approval), "approval", deps(fetcher))).status, 200);
  assert.deepEqual(paths, [
    contract.vehicleServicesCatchmentV2Paths.tracking, contract.vehicleServicesCatchmentV2Paths.approval,
    contract.vehicleServicesCatchmentV2Paths.tracking, contract.vehicleServicesCatchmentV2Paths.approval,
  ]);
  for (const quote of [
    { ...reviewed.quote, id: id },
    { ...reviewed.quote, validUntil: "2000-01-01T00:00:00Z" },
    { ...reviewed.quote, details: { ...reviewed.quote.details, payer: "insurer" } },
    result.quote,
  ]) {
    const invalid = (async () => Response.json({ ...reviewed, quote })) as typeof fetch;
    assert.equal((await handleV2(request(approval), "approval", deps(invalid))).status, 409);
  }
});

test("private invoice response is bound to requested ID", async () => {
  const invoice = { contractVersion: 2, invoiceId: quoteId, number: "SYN-1", currency: "GHS", totalMinor: "1000", contentSha256: "a".repeat(64) };
  const fetcher = (async (url: URL | RequestInfo, init?: RequestInit) => {
    assert.equal(new URL(String(url)).pathname, contract.vehicleServicesCatchmentV2PrivatePaths.invoice);
    assert.equal(JSON.parse(String(init?.body)).customerSubject, "verified-synthetic-subject");
    return Response.json(invoice);
  }) as typeof fetch;
  assert.equal((await handleV2(request({ externalRequestId: id, invoiceId: quoteId }), "invoice", deps(fetcher))).status, 200);
  assert.equal((await handleV2(request({ externalRequestId: id, invoiceId: id }), "invoice", deps(fetcher))).status, 502);
});

test("acceptance stays closed until payer and exclusions are confirmed", async () => {
  let calls = 0;
  const fetcher = mock(() => { calls++; });
  const response = await handleV2(request({ externalRequestId: id, deliveryId, quoteId, decision: "accept", consent: true }),
    "approval", { ...deps(fetcher), quoteAcceptanceReady: false });
  assert.equal(response.status, 409);
  assert.equal(calls, 0);
});
