import { randomUUID } from "node:crypto";
import { browserApproval, browserInvoice, browserSubmission, browserTracking, browserZone } from "./v2-browser";
import {
  vehicleServicesCatchmentV2Approval, vehicleServicesCatchmentV2Paths,
  vehicleServicesCatchmentV2DetailedResult, vehicleServicesCatchmentV2CapturedSubmission, vehicleServicesCatchmentV2Tracking,
  vehicleServicesCatchmentV2PrivatePaths, vehicleServicesCatchmentV2ZoneRequest, vehicleServicesCatchmentV2ZoneResult,
  vehicleServicesCatchmentV2InvoiceRequest, vehicleServicesCatchmentV2InvoiceResult,
} from "./v2-contract";
import { type IdentityServices } from "./v2-identity";
import { customerConfig, customerRuntime, type CustomerRuntime } from "../customer/runtime";
import { customerIdentityFor } from "../customer/store";
import { signDelivery } from "./v2-signing";

type Env = Pick<CustomerRuntime, "VMMS_CATCHMENT_V2_ENABLED" | "VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED" | "VMMS_ORIGIN" | "VEHICLE_SERVICES_ORIGIN" | "VMMS_V2_KEY_ID" | "VMMS_V2_HMAC_SECRET">;
export function v2Config(env: Env) {
  if (env.VMMS_CATCHMENT_V2_ENABLED !== "true" || env.VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED !== "true" ||
      !env.VMMS_ORIGIN || !env.VEHICLE_SERVICES_ORIGIN || !env.VMMS_V2_KEY_ID ||
      !/^[A-Za-z0-9._-]{1,80}$/.test(env.VMMS_V2_KEY_ID) || (env.VMMS_V2_HMAC_SECRET?.length ?? 0) < 32) return null;
  try {
    const vmms = new URL(env.VMMS_ORIGIN), site = new URL(env.VEHICLE_SERVICES_ORIGIN);
    if (vmms.protocol !== "https:" || site.protocol !== "https:" ||
        vmms.href !== vmms.origin + "/" || site.href !== site.origin + "/") return null;
    return { origin: vmms.origin, site: site.origin, keyId: env.VMMS_V2_KEY_ID, secret: env.VMMS_V2_HMAC_SECRET! };
  } catch { return null; }
}
export function v2Ready() {
  const auth = customerConfig(), vmms = v2Config(customerRuntime());
  return !!auth && !!vmms && auth.origin === vmms.site;
}
async function readJson(input: Pick<Request, "body" | "headers">, max: number): Promise<unknown> {
  if (!input.body || Number(input.headers.get("content-length") || 0) > max) throw new Error("size");
  const reader = input.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); throw new Error("size"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
type Dependencies = { env: Env; identity: IdentityServices; ready: boolean; quoteAcceptanceReady?: boolean; fetcher: typeof fetch };

// The route uses the closed production identity seam. Tests inject synthetic
// identity, consent storage and transport without contacting VMMS.
export async function handleV2(request: Request, action: string, supplied?: Dependencies) {
  const runtime = customerRuntime();
  const authConfig = customerConfig(runtime);
  const vmmsConfig = v2Config(runtime);
  const deps: Dependencies | null = supplied ?? (authConfig && vmmsConfig?.site === authConfig.origin ? {
    env: runtime, identity: customerIdentityFor(authConfig.db), ready: true,
    quoteAcceptanceReady: runtime.CUSTOMER_CATCHMENT_ACCEPTANCE_ENABLED === "true", fetcher: fetch,
  } : null);
  if (!deps) return Response.json({ error: "Direct requests are paused pending contract and identity verification." },
    { status: 503, headers: { "Cache-Control": "no-store" } });
  const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  const config = v2Config(deps.env);
  if (!config || !deps.ready) return reply({ error: "Direct requests are paused pending contract and identity verification." }, 503);
  if (request.headers.get("origin") !== config.site || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return reply({ error: "Request could not be verified." }, 403);
  if (!["submission", "tracking", "approval", "zone", "invoice"].includes(action)) return reply({ error: "Unknown action." }, 404);
  let input: unknown;
  try { input = await readJson(request, 16384); } catch { return reply({ error: "Invalid request." }, 400); }
  try {
    const link = await deps.identity.resolve(request);
    if (!link) return reply({ error: "A verified linked account is required." }, 403);
    let body: unknown, deliveryId: string;
    if (action === "submission") {
      const parsed = browserSubmission.safeParse(input);
      if (!parsed.success) return reply({ error: "Invalid request." }, 400);
      const { deliveryId: id, ...d } = parsed.data;
      if (!link.vehicleReferences.includes(d.vehicleReference)) return reply({ error: "Vehicle access could not be verified." }, 403);
      deliveryId = id;
      body = vehicleServicesCatchmentV2CapturedSubmission.parse({ contractVersion: 2, ...d, customerSubject: link.subject });
    } else if (action === "tracking") {
      const parsed = browserTracking.safeParse(input);
      if (!parsed.success) return reply({ error: "Invalid request." }, 400);
      deliveryId = parsed.data.deliveryId;
      body = vehicleServicesCatchmentV2Tracking.parse({
        contractVersion: 2, externalRequestId: parsed.data.externalRequestId, customerSubject: link.subject,
      });
    } else if (action === "zone") {
      if (!browserZone.safeParse(input).success) return reply({ error: "Invalid request." }, 400);
      deliveryId = randomUUID();
      body = vehicleServicesCatchmentV2ZoneRequest.parse({ contractVersion: 2 });
    } else if (action === "invoice") {
      const parsed = browserInvoice.safeParse(input);
      if (!parsed.success) return reply({ error: "Invalid request." }, 400);
      deliveryId = randomUUID();
      body = vehicleServicesCatchmentV2InvoiceRequest.parse({ contractVersion: 2, ...parsed.data, customerSubject: link.subject });
    } else {
      const parsed = browserApproval.safeParse(input);
      if (!parsed.success) return reply({ error: "Invalid request." }, 400);
      const d = parsed.data;
      // Do not read mutable quote state before replay. VMMS checks the disclosure
      // on first delivery and returns the immutable receipt for an exact retry.
      if (d.decision === "accept" && !deps.quoteAcceptanceReady)
        return reply({ error: "Quote disclosure requires staff confirmation." }, 409);
      const consentReference = await deps.identity.recordConsent(link, d);
      if (!consentReference) return reply({ error: "Consent recording is unavailable." }, 503);
      deliveryId = d.deliveryId;
      body = vehicleServicesCatchmentV2Approval.parse({
        contractVersion: 2, externalRequestId: d.externalRequestId, customerSubject: link.subject,
        quoteId: d.quoteId, disclosureDigest: d.disclosureDigest, decision: d.decision, consentReference,
      });
    }
    const path = action === "zone" || action === "invoice" ? vehicleServicesCatchmentV2PrivatePaths[action] :
      vehicleServicesCatchmentV2Paths[action as keyof typeof vehicleServicesCatchmentV2Paths];
    const bytes = JSON.stringify(body);
    const response = await deps.fetcher(new URL(path, config.origin), {
      method: "POST", headers: signDelivery(path, bytes, deliveryId, config.keyId, config.secret),
      body: bytes, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (response.status === 409 || response.status === 422) return reply({ error: "The request or quote needs a new review." }, 409);
    if (response.status === 401 || response.status === 403 || response.status === 404) return reply({ error: "Access could not be verified." }, 403);
    if (response.status === 429) return reply({ error: "Too many attempts. Try again later." }, 429);
    if (!response.ok) throw new Error("upstream");
    const raw = await readJson(response, 65536);
    if (action === "zone") return reply(vehicleServicesCatchmentV2ZoneResult.parse(raw), 200);
    if (action === "invoice") {
      const invoice = vehicleServicesCatchmentV2InvoiceResult.parse(raw);
      if (invoice.invoiceId !== (input as { invoiceId: string }).invoiceId) throw new Error("mismatch");
      return reply(invoice, 200);
    }
    const result = vehicleServicesCatchmentV2DetailedResult.parse(raw);
    if (result.externalRequestId !== (body as { externalRequestId: string }).externalRequestId) throw new Error("mismatch");
    return reply(result, 200);
  } catch {
    return reply({ error: action === "tracking" ? "Tracking is unavailable." : "Outcome unknown. Retry the same delivery or contact the team." }, 502);
  }
}
