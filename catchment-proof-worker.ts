import { WorkerEntrypoint } from "cloudflare:workers";
import { stagingCatchment, STAGING_REQUEST_ID, type StagingCatchmentEnv } from "./src/lib/customer/staging-catchment";
import { SESSION_COOKIE } from "./src/lib/customer/store";

type ProofEnv = StagingCatchmentEnv & { STAGING_SYNTHETIC_SESSION_TOKEN?: string };
// No HTTP invocation. The owner must explicitly bind the named entrypoint
// from an approved private caller. There is no public or scheduled trigger.
const privateWorker = { fetch() { return new Response(null, { status: 404 }); } };
export default privateWorker;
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
    const results: { action: string; status: number }[] = [];
    try {
      const origin = env.STAGING_CATCHMENT_ORIGIN!;
      for (const action of ["zone", "submission", "tracking", "approval", "invoice"] as const) {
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
        const response = await stagingCatchment(request, action, env);
        results.push({ action, status: response.status });
        if (!response.ok) break;
      }
    } catch { /* Store only status codes, never payloads or credentials. */ }
    await db.prepare("UPDATE staging_proof_run SET state='complete', result=? WHERE id='catchment-synthetic-v2' AND state='running'")
      .bind(JSON.stringify(results)).run();
    return { status: "complete", results };
  }
}
