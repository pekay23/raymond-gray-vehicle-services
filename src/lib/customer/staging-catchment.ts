import { handleV2 } from "../catchment/v2-gateway";
import { customerIdentityFor } from "./store";
import type { CustomerDatabase } from "./runtime";

export type StagingCatchmentEnv = {
  STAGING_CATCHMENT_SYNTHETIC_ENABLED?: string;
  STAGING_CATCHMENT_ORIGIN?: string;
  STAGING_CATCHMENT_KEY_ID?: string;
  STAGING_CATCHMENT_HMAC_SECRET?: string;
  STAGING_CUSTOMER_DB?: CustomerDatabase;
  STAGING_VMMS?: { fetch(request: Request): Promise<Response> };
};
export const STAGING_REQUEST_ID = "c02b4b5b-8b6f-4a31-8c09-1c81a9000004";
export const STAGING_KEY_ID = "rg-catchment-pilot-v2";
export const STAGING_VMMS_ORIGIN = "https://raymond-gray-vmms-employee-stage.workers.dev";
// This adapter is reachable only after the staging Worker's existing access
// check. Its service binding must point to an independently isolated VMMS.
export async function stagingCatchment(request: Request, action: string, env: StagingCatchmentEnv) {
  const deny = () => Response.json({ error: "Synthetic staging proof unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (env.STAGING_CATCHMENT_SYNTHETIC_ENABLED !== "true" || !env.STAGING_CUSTOMER_DB ||
      !env.STAGING_VMMS || !env.STAGING_CATCHMENT_ORIGIN || !env.STAGING_CATCHMENT_KEY_ID ||
      !env.STAGING_CATCHMENT_HMAC_SECRET || env.STAGING_CATCHMENT_HMAC_SECRET.length < 32 ||
      env.STAGING_CATCHMENT_KEY_ID !== STAGING_KEY_ID) return deny();
  try {
    const origin = new URL(env.STAGING_CATCHMENT_ORIGIN);
    if (origin.protocol !== "https:" || !/^raymond-gray-vehicle-services-staging\.[a-z0-9-]+\.workers\.dev$/.test(origin.hostname) ||
        origin.href !== origin.origin + "/" || new URL(request.url).origin !== origin.origin) return deny();
    if (!["submission", "tracking", "approval", "zone", "invoice"].includes(action)) return deny();
    if (action !== "zone") {
      if (Number(request.headers.get("content-length") || 0) > 16384) return deny();
      const reader = request.clone().body?.getReader();
      if (!reader) return deny();
      const chunks: Uint8Array[] = []; let length = 0;
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.length;
        if (length > 16384) { void reader.cancel(); return deny(); }
        chunks.push(part.value);
      }
      const body = JSON.parse(await new Blob(chunks as BlobPart[]).text()) as { externalRequestId?: string };
      if (body.externalRequestId !== STAGING_REQUEST_ID) return deny();
    }
    const identity = customerIdentityFor(env.STAGING_CUSTOMER_DB);
    const service = env.STAGING_VMMS;
    return handleV2(request, action, {
      env: { VMMS_CATCHMENT_V2_ENABLED: "true", VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: "true",
        VMMS_ORIGIN: STAGING_VMMS_ORIGIN, VEHICLE_SERVICES_ORIGIN: origin.origin,
        VMMS_V2_KEY_ID: env.STAGING_CATCHMENT_KEY_ID, VMMS_V2_HMAC_SECRET: env.STAGING_CATCHMENT_HMAC_SECRET },
      ready: true, quoteAcceptanceReady: true,
      identity: {
        async resolve(r) {
          const link = await identity.resolve(r);
          if (!link || link.subject !== "rg-catchment-pilot-customer-20261231" ||
              link.vehicleReferences.some(v => v !== "rg-catchment-pilot-vehicle-20261231")) return null;
          return link;
        },
        recordConsent: (link, input) => identity.recordConsent(link, input),
      },
      fetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.origin !== STAGING_VMMS_ORIGIN ||
            !/^\/api\/v1\/integrations\/vehicle-services\/v2\/(requests|tracking|approvals|zone|invoice)$/.test(url.pathname))
          throw new Error("Unexpected staging destination");
        // Reserve before sending. Failed and retried calls consume budget too.
        const now = Math.floor(Date.now() / 1000);
        const reservation = await env.STAGING_CUSTOMER_DB!.prepare(`UPDATE staging_catchment_budget SET used=used+1
          WHERE proof_id='catchment-synthetic-v2' AND starts_at<=? AND ends_at>?
          AND ends_at-starts_at<=900 AND used<20 RETURNING used`)
          .bind(now, now).first<{ used: number }>();
        if (!reservation) throw new Error("Staging proof budget unavailable");
        return service.fetch(new Request(url, init));
      }) as typeof fetch,
    });
  } catch { return deny(); }
}
