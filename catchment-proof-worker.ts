import { WorkerEntrypoint } from "cloudflare:workers";
import { stagingCatchment, STAGING_REQUEST_ID, type StagingCatchmentEnv } from "./src/lib/customer/staging-catchment";
import { SESSION_COOKIE } from "./src/lib/customer/store";

type ProofEnv = StagingCatchmentEnv & { STAGING_SYNTHETIC_SESSION_TOKEN?: string };
// No HTTP invocation. The owner must explicitly bind the named entrypoint
// from an approved private caller. There is no public or scheduled trigger.
const privateWorker = { fetch() { return new Response(null, { status: 404 }); } };
export default privateWorker;

// Expectations describe the isolated VMMS fixture without approved policy or
// finance authority. A local denial never satisfies an upstream denial probe.
const matrix = [
  { action: "zone", kind: "denial-probe", upstream: 409, gateway: 409 },
  { action: "submission", kind: "authorized", upstream: 200, gateway: 200 },
  { action: "tracking", kind: "authorized", upstream: 200, gateway: 200 },
  { action: "approval", kind: "authorized", upstream: 200, gateway: 200 },
  { action: "invoice", kind: "denial-probe", upstream: 403, gateway: 403 },
] as const;
type ProbeResult = {
  action: typeof matrix[number]["action"];
  kind: typeof matrix[number]["kind"];
  upstreamStatus: number | null;
  gatewayStatus: number | null;
  outcome: "expected" | "unexpected" | "skipped";
};
export class SyntheticCatchmentProof extends WorkerEntrypoint<ProofEnv> {
  async run() {
    const env = this.env, db = env.STAGING_CUSTOMER_DB;
    if (!db || !env.STAGING_SYNTHETIC_SESSION_TOKEN ||
        !/^[a-f0-9]{64}$/.test(env.STAGING_SYNTHETIC_SESSION_TOKEN) ||
        env.STAGING_CATCHMENT_SYNTHETIC_ENABLED !== "true") return { status: "disabled" };
    const now = Math.floor(Date.now()/1000);
    const claim = await db.prepare(`UPDATE staging_proof_run SET state='running'
      WHERE id='catchment-synthetic-v2' AND state='ready' AND EXISTS
      (SELECT 1 FROM staging_catchment_budget WHERE proof_id='catchment-synthetic-v2'
       AND starts_at<=? AND ends_at>? AND used=0 AND ends_at-starts_at<=900) RETURNING id`)
      .bind(now,now).first<{id:string}>();
    if (!claim) return { status: "unavailable" };
    const results: ProbeResult[] = [];
    let submitted = false;
    const origin = env.STAGING_CATCHMENT_ORIGIN!;
    for (const expected of matrix) {
      const { action, kind } = expected;
      if (action !== "zone" && action !== "submission" && !submitted) {
        results.push({ action, kind, upstreamStatus: null, gatewayStatus: null, outcome: "skipped" });
        continue;
      }
      const observation: { status: number | null } = { status: null };
      let gatewayStatus: number | null = null;
      try {
        const body = action === "zone" ? {} : action === "submission" ? {
          externalRequestId: STAGING_REQUEST_ID, deliveryId: crypto.randomUUID(), revision: 1,
          vehicleReference: "rg-catchment-pilot-vehicle-20261231", service: "home",
          pickup: { address: "Synthetic pilot location", point: null, correctedByCustomer: true,
            capture: { source: "manual", capturedAt: new Date().toISOString(), accuracyMetres: null } },
          destination: null, condition: "Synthetic pilot only", destinationAgreement: false,
        } : action === "tracking" ? { externalRequestId: STAGING_REQUEST_ID, deliveryId: crypto.randomUUID() }
        : action === "approval" ? { externalRequestId: STAGING_REQUEST_ID, deliveryId: crypto.randomUUID(),
          quoteId: null, disclosureDigest: null, decision: "callback", consent: true }
        : { externalRequestId: STAGING_REQUEST_ID, invoiceId: STAGING_REQUEST_ID };
        const request = new Request(origin + "/api/catchment-v2/" + action, {
          method: "POST", headers: { origin, "content-type": "application/json",
            cookie: SESSION_COOKIE + "=" + env.STAGING_SYNTHETIC_SESSION_TOKEN }, body: JSON.stringify(body),
        });
        const service = env.STAGING_VMMS;
        const observedEnv = { ...env, STAGING_VMMS: service ? {
          async fetch(r: Request) {
            const response = await service.fetch(r);
            observation.status = response.status;
            return response;
          },
        } : undefined };
        const response = await stagingCatchment(request, action, observedEnv);
        gatewayStatus = response.status;
      } catch { /* Never persist exceptions, payloads or credentials. */ }
      const upstreamStatus = observation.status;
      const outcome = upstreamStatus === expected.upstream && gatewayStatus === expected.gateway
        ? "expected" : "unexpected";
      results.push({ action, kind, upstreamStatus, gatewayStatus, outcome });
      if (action === "submission") submitted = outcome === "expected";
    }
    await db.prepare("UPDATE staging_proof_run SET state='complete', result=? WHERE id='catchment-synthetic-v2' AND state='running'")
      .bind(JSON.stringify({ verdict: results.every(r => r.outcome === "expected") ? "passed" : "failed", results })).run();
    return { status: "complete", verdict: results.every(r => r.outcome === "expected") ? "passed" : "failed", results };
  }
}
